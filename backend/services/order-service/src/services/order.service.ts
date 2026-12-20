import { AppError, createPagination, hasPrismaErrorCode } from "@fruit-management/shared";
import { randomInt } from "node:crypto";
import { Prisma, type OrderStatus } from "../generated/prisma/client";
import type { Prisma as PrismaTypes } from "../generated/prisma/client";
import { paymentClientApi, type PaymentSnapshot } from "../clients/payment.client";
import { productClientApi, type ProductSnapshot } from "../clients/product.client";
import { promotionClientApi } from "../clients/promotion.client";
import { userClientApi } from "../clients/user.client";
import { toOrderDto, toOrderListItemDto } from "../dtos/order.dto";
import { logger } from "../config/logger";
import { orderRepository } from "../repositories/order.repository";
import { executeCheckoutSideEffects } from "./checkout-orchestration";
import { CheckoutIdempotency } from "./checkout-idempotency";
import {
    assertOrderPaymentAllowsCompletion,
    assertOrderPaymentAllowsConfirmation,
    assertOrderTransition,
    assertQuantityAllowed,
    calculateOrderAmounts,
} from "./order-domain";
import type { StockQuantity } from "./order.types";
import type {
    CheckoutInput,
    CustomerOrderListQuery,
    ManagementOrderListQuery,
} from "../validators/order.validator";
import type { Order } from "../generated/prisma/client";

function orderNotFound(): AppError {
    return new AppError(404, "ORDER_NOT_FOUND", "Order not found");
}

function cartItemNotFound(): AppError {
    return new AppError(404, "CART_ITEM_NOT_FOUND", "Cart item not found");
}

function createOrderCode(now: Date): string {
    const date = [
        now.getUTCFullYear().toString().padStart(4, "0"),
        (now.getUTCMonth() + 1).toString().padStart(2, "0"),
        now.getUTCDate().toString().padStart(2, "0"),
    ].join("");
    const suffix = randomInt(0, 1_000_000).toString().padStart(6, "0");
    return `ORD-${date}-${suffix}`;
}

async function createOrderWithUniqueCode(
    orderData: Omit<Prisma.OrderCreateInput, "orderCode">,
    now: Date,
): Promise<OrderWithItems> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
        try {
            return await orderRepository.createOrder({
                ...orderData,
                orderCode: createOrderCode(now),
            });
        } catch (error) {
            if (!hasPrismaErrorCode(error, "P2002") || attempt === 4) throw error;
        }
    }
    throw new AppError(503, "SERVICE_UNAVAILABLE", "Could not generate a unique order code");
}

function unavailableProduct(): AppError {
    return new AppError(409, "PRODUCT_UNAVAILABLE", "One or more selected products are unavailable");
}

function getSnapshotById(snapshots: ProductSnapshot[], supplierProductId: string): ProductSnapshot {
    const snapshot = snapshots.find((item) => item.id === supplierProductId);
    if (!snapshot) throw unavailableProduct();
    return snapshot;
}

function toStockItems(items: Array<{ supplierProductId: string; quantity: number }>): StockQuantity[] {
    return items.map(({ supplierProductId, quantity }) => ({ supplierProductId, quantity }));
}

function logCompensationFailure(requestId: string, orderId: string, step: string, error: unknown): void {
    logger.error(
        {
            requestId,
            orderId,
            step,
            errorMessage: error instanceof Error ? error.message : "Unknown compensation error",
        },
        "Order downstream compensation failed",
    );
}

function buildOrderWhere(
    query: CustomerOrderListQuery | ManagementOrderListQuery,
    userId?: string,
): Prisma.OrderWhereInput {
    const where: Prisma.OrderWhereInput = {};
    if (userId) where.userId = userId;
    if (query.status) where.status = query.status;
    if ("userId" in query && query.userId) where.userId = query.userId;
    if ("search" in query && query.search) {
        where.OR = [
            { orderCode: { contains: query.search, mode: "insensitive" } },
            { customerName: { contains: query.search, mode: "insensitive" } },
            { customerPhone: { contains: query.search, mode: "insensitive" } },
        ];
    }
    return where;
}

function assertPromotionCalculationMatches(
    calculation: Awaited<ReturnType<typeof promotionClientApi.calculate>>,
    amounts: ReturnType<typeof calculateOrderAmounts>,
): void {
    const suppliedTotal = new Prisma.Decimal(calculation.productDiscountAmount).toDecimalPlaces(2);
    if (!suppliedTotal.equals(new Prisma.Decimal(amounts.productDiscountAmount))) {
        throw new AppError(502, "BAD_GATEWAY", "Promotion service returned inconsistent item discounts");
    }
    const suppliedVoucherDiscount = new Prisma.Decimal(calculation.voucherDiscountAmount).toDecimalPlaces(2);
    if (!suppliedVoucherDiscount.equals(new Prisma.Decimal(amounts.voucherDiscountAmount))) {
        throw new AppError(502, "BAD_GATEWAY", "Promotion service returned inconsistent voucher discounts");
    }
    const finalMerchandiseAmount = new Prisma.Decimal(amounts.totalAmount)
        .minus(amounts.shippingFee)
        .toDecimalPlaces(2);
    if (!new Prisma.Decimal(calculation.finalMerchandiseAmount).toDecimalPlaces(2).equals(finalMerchandiseAmount)) {
        throw new AppError(502, "BAD_GATEWAY", "Promotion service returned an inconsistent final merchandise amount");
    }
}

type OrderWithItems = PrismaTypes.OrderGetPayload<{ include: { items: true } }>;

async function getOrderOrThrow(id: string): Promise<OrderWithItems> {
    const order = await orderRepository.findOrderById(id);
    if (!order) throw orderNotFound();
    return order;
}

async function getPaymentOrThrow(orderId: string, requestId: string): Promise<PaymentSnapshot> {
    const payment = await paymentClientApi.getByOrder(orderId, requestId);
    if (!payment) {
        throw new AppError(409, "INVALID_PAYMENT_STATUS", "Payment record is required for this order operation");
    }
    return payment;
}

async function transitionOrder(
    order: Order,
    nextStatus: OrderStatus,
    data: Prisma.OrderUpdateManyMutationInput,
): Promise<Order> {
    assertOrderTransition(order.status, nextStatus);
    const result = await orderRepository.updateOrderIfStatus(order.id, [order.status], {
        ...data,
        status: nextStatus,
    });
    if (result.count !== 1) {
        throw new AppError(409, "INVALID_ORDER_STATUS", "Order status changed before the operation completed");
    }
    const updatedOrder = await orderRepository.findOrderById(order.id);
    if (!updatedOrder) throw orderNotFound();
    return updatedOrder;
}

const checkoutIdempotency = new CheckoutIdempotency<ReturnType<typeof toOrderDto>>();

export const orderService = {
    async getCart(userId: string, requestId: string) {
        const cart = await orderRepository.getOrCreateCart(userId);
        const snapshots = cart.items.length
            ? await productClientApi.getBatch(
                [...new Set(cart.items.map((item) => item.supplierProductId))],
                requestId,
            )
            : [];
        const productsById = new Map(snapshots.map((snapshot) => [snapshot.id, snapshot]));

        return {
            id: cart.id,
            userId: cart.userId,
            items: cart.items.map((item) => {
                const snapshot = productsById.get(item.supplierProductId);
                const quantity = item.quantity.toNumber();
                const hasStock = snapshot?.inventory !== null &&
                    snapshot?.inventory !== undefined &&
                    snapshot.inventory.stock >= quantity;
                const isAvailable = Boolean(snapshot?.isAvailable && hasStock);

                return {
                    id: item.id,
                    supplierProductId: item.supplierProductId,
                    quantity,
                    product: snapshot
                        ? {
                            productId: snapshot.productId,
                            productName: snapshot.product.name,
                            supplierId: snapshot.supplierId,
                            supplierName: snapshot.supplier.name,
                            sku: snapshot.sku,
                            unitName: snapshot.product.unit.name,
                            imageUrl: snapshot.images[0]?.imageUrl ?? null,
                            price: snapshot.price,
                            stock: snapshot.inventory?.stock ?? null,
                            allowDecimal: snapshot.product.unit.allowDecimal,
                        }
                        : null,
                    isAvailable,
                    warning: isAvailable
                        ? null
                        : snapshot?.isAvailable
                            ? "INSUFFICIENT_STOCK"
                            : "PRODUCT_UNAVAILABLE",
                    createdAt: item.createdAt,
                    updatedAt: item.updatedAt,
                };
            }),
        };
    },

    async addCartItem(userId: string, input: { supplierProductId: string; quantity: number }, requestId: string) {
        const cart = await orderRepository.getOrCreateCart(userId);
        const [snapshot] = await productClientApi.getBatch([input.supplierProductId], requestId);
        if (!snapshot?.isAvailable || !snapshot.inventory) throw unavailableProduct();
        assertQuantityAllowed(input.quantity, snapshot.product.unit.allowDecimal);

        const item = await orderRepository.transaction(async (transaction) => {
            const updatedItem = await orderRepository.upsertCartItem(
                transaction,
                cart.id,
                input.supplierProductId,
                input.quantity,
            );
            const nextQuantity = updatedItem.quantity.toNumber();
            assertQuantityAllowed(nextQuantity, snapshot.product.unit.allowDecimal);
            if (nextQuantity > snapshot.inventory!.stock) {
                throw new AppError(409, "INSUFFICIENT_STOCK", "Requested quantity exceeds available stock");
            }
            return updatedItem;
        });

        return {
            id: item.id,
            supplierProductId: item.supplierProductId,
            quantity: item.quantity.toNumber(),
            createdAt: item.createdAt,
            updatedAt: item.updatedAt,
        };
    },

    async updateCartItem(userId: string, itemId: string, quantity: number, requestId: string) {
        const cart = await orderRepository.getOrCreateCart(userId);
        const item = await orderRepository.findCartItem(itemId, cart.id);
        if (!item) throw cartItemNotFound();

        const [snapshot] = await productClientApi.getBatch([item.supplierProductId], requestId);
        if (!snapshot?.isAvailable || !snapshot.inventory) throw unavailableProduct();
        assertQuantityAllowed(quantity, snapshot.product.unit.allowDecimal);
        if (quantity > snapshot.inventory.stock) {
            throw new AppError(409, "INSUFFICIENT_STOCK", "Requested quantity exceeds available stock");
        }

        const updatedItem = await orderRepository.transaction((transaction) =>
            orderRepository.updateCartItemQuantity(transaction, item.id, quantity));
        return {
            id: updatedItem.id,
            supplierProductId: updatedItem.supplierProductId,
            quantity: updatedItem.quantity.toNumber(),
            createdAt: updatedItem.createdAt,
            updatedAt: updatedItem.updatedAt,
        };
    },

    async removeCartItem(userId: string, itemId: string) {
        const cart = await orderRepository.getOrCreateCart(userId);
        const result = await orderRepository.deleteCartItem(itemId, cart.id);
        if (result.count === 0) throw cartItemNotFound();
    },

    async clearCart(userId: string) {
        const cart = await orderRepository.getOrCreateCart(userId);
        await orderRepository.deleteCartItems(cart.id);
    },

    async checkout(userId: string, input: CheckoutInput, requestId: string) {
        const cart = await orderRepository.getOrCreateCart(userId);
        const selectedCartItems = await orderRepository.findCartItemsByIds(cart.id, input.cartItemIds);
        if (selectedCartItems.length !== input.cartItemIds.length) {
            throw new AppError(400, "VALIDATION_ERROR", "One or more selected cart items do not belong to this cart");
        }
        const selectedItems = input.cartItemIds.map((id) =>
            selectedCartItems.find((item) => item.id === id)!);
        const snapshots = await productClientApi.getBatch(
            [...new Set(selectedItems.map((item) => item.supplierProductId))],
            requestId,
        );
        const productItems = selectedItems.map((cartItem) => {
            const snapshot = getSnapshotById(snapshots, cartItem.supplierProductId);
            const quantity = cartItem.quantity.toNumber();
            if (!snapshot.isAvailable || !snapshot.inventory) throw unavailableProduct();
            if (snapshot.inventory.stock < quantity) {
                throw new AppError(409, "INSUFFICIENT_STOCK", "Requested quantity exceeds available stock");
            }
            assertQuantityAllowed(quantity, snapshot.product.unit.allowDecimal);
            return { cartItem, snapshot, quantity };
        });

        const calculation = await promotionClientApi.calculate({
            userId,
            ...(input.voucherCode ? { voucherCode: input.voucherCode.toUpperCase() } : {}),
            items: productItems.map(({ snapshot, quantity }) => ({
                supplierProductId: snapshot.id,
                unitPrice: snapshot.price,
                quantity,
            })),
        }, requestId);
        const itemDiscounts = new Map(
            calculation.itemDiscounts.map((item) => [item.supplierProductId, item.discountAmount]),
        );
        if (itemDiscounts.size !== productItems.length ||
            productItems.some(({ snapshot }) => !itemDiscounts.has(snapshot.id))) {
            throw new AppError(502, "BAD_GATEWAY", "Promotion service returned incomplete item discounts");
        }

        const amounts = calculateOrderAmounts(
            productItems.map(({ snapshot, quantity }) => ({
                supplierProductId: snapshot.id,
                price: snapshot.price,
                quantity,
                discountAmount: itemDiscounts.get(snapshot.id)!,
            })),
            calculation.voucherDiscountAmount,
        );
        assertPromotionCalculationMatches(calculation, amounts);
        const voucher = calculation.voucher;
        if (voucher && !new Prisma.Decimal(voucher.voucherDiscountAmount)
            .toDecimalPlaces(2).equals(new Prisma.Decimal(amounts.voucherDiscountAmount))) {
            throw new AppError(502, "BAD_GATEWAY", "Promotion service returned inconsistent voucher discounts");
        }
        if (amounts.totalAmount <= 0) {
            throw new AppError(400, "VALIDATION_ERROR", "The order total must be greater than zero");
        }

        const needsUserProfile = !input.customerName || !input.customerPhone || !input.shippingAddress;
        const profile = needsUserProfile ? await userClientApi.getById(userId, requestId) : null;
        const customerName = input.customerName ?? profile?.displayName;
        const customerPhone = input.customerPhone ?? profile?.phone;
        const receiverAddress = input.shippingAddress ?? profile?.address;
        if (!customerName || !customerPhone || !receiverAddress) {
            throw new AppError(400, "VALIDATION_ERROR", "Customer name, phone, and shipping address are required");
        }

        const order = await createOrderWithUniqueCode({
            userId,
            customerName,
            customerPhone,
            shippingAddress: receiverAddress,
            note: input.note ?? null,
            status: "PENDING",
            subTotal: new Prisma.Decimal(amounts.subTotal),
            productDiscountAmount: new Prisma.Decimal(amounts.productDiscountAmount),
            voucherDiscountAmount: new Prisma.Decimal(amounts.voucherDiscountAmount),
            voucherId: voucher?.voucherId ?? null,
            voucherCode: voucher?.voucherCode ?? null,
            shippingFee: new Prisma.Decimal(amounts.shippingFee),
            totalAmount: new Prisma.Decimal(amounts.totalAmount),
            items: {
                create: productItems.map(({ snapshot, quantity }) => {
                    const line = amounts.lines.find((item) => item.supplierProductId === snapshot.id)!;
                    return {
                        supplierProductId: snapshot.id,
                        productId: snapshot.productId,
                        productName: snapshot.product.name,
                        supplierId: snapshot.supplierId,
                        supplierName: snapshot.supplier.name,
                        sku: snapshot.sku,
                        unitName: snapshot.product.unit.name,
                        costPrice: new Prisma.Decimal(snapshot.costPrice),
                        price: new Prisma.Decimal(snapshot.price),
                        quantity: new Prisma.Decimal(quantity),
                        discountAmount: new Prisma.Decimal(line.discountAmount),
                        subTotal: new Prisma.Decimal(line.subTotal),
                    };
                }),
            },
        }, new Date());
        const stockItems = toStockItems(productItems.map(({ snapshot, quantity }) => ({
            supplierProductId: snapshot.id,
            quantity,
        })));

        await executeCheckoutSideEffects({
            deductStock: () => productClientApi.deductStock(stockItems, requestId),
            reserveVoucher: async () => {
                if (!voucher) return;
                await promotionClientApi.reserveVoucher({
                    voucherId: voucher.voucherId,
                    userId,
                    orderId: order.id,
                    discountAmount: amounts.voucherDiscountAmount,
                }, requestId);
            },
            createPayment: async () => {
                await paymentClientApi.create({
                    orderId: order.id,
                    method: input.paymentMethod,
                    amount: amounts.totalAmount,
                    currency: "VND",
                }, requestId);
            },
            removePurchasedCartItems: async () => {
                await orderRepository.deleteCartItems(cart.id, input.cartItemIds);
            },
            cancelPayment: async () => {
                await paymentClientApi.cancelByOrder(order.id, requestId);
            },
            releaseVoucher: async () => {
                if (!voucher) return;
                await promotionClientApi.releaseVoucher(order.id, voucher.voucherId, requestId);
            },
            restoreStock: async (items) => productClientApi.restoreStock(items, requestId),
            markOrderCancelled: async (reason) => {
                await orderRepository.updateOrderIfStatus(order.id, ["PENDING"], {
                    status: "CANCELLED",
                    cancelReason: reason,
                    cancelledAt: new Date(),
                });
            },
            onCompensationFailure: (step, error) =>
                logCompensationFailure(requestId, order.id, step, error),
        }, stockItems, Boolean(voucher));

        return toOrderDto(order);
    },

    async checkoutWithIdempotency(
        userId: string,
        input: CheckoutInput,
        requestId: string,
        idempotencyKey: string | undefined,
    ) {
        if (!idempotencyKey) return this.checkout(userId, input, requestId);
        return checkoutIdempotency.execute(
            userId,
            idempotencyKey,
            () => this.checkout(userId, input, requestId),
        );
    },

    async listCustomerOrders(userId: string, query: CustomerOrderListQuery) {
        const { orders, totalItems } = await orderRepository.listOrders(buildOrderWhere(query, userId), query.page, query.limit);
        return {
            items: orders.map(toOrderListItemDto),
            pagination: createPagination(query.page, query.limit, totalItems),
        };
    },

    async listManagementOrders(query: ManagementOrderListQuery) {
        const { orders, totalItems } = await orderRepository.listOrders(buildOrderWhere(query), query.page, query.limit);
        return {
            items: orders.map(toOrderListItemDto),
            pagination: createPagination(query.page, query.limit, totalItems),
        };
    },

    async getCustomerOrder(id: string, userId: string, requestId: string) {
        const order = await getOrderOrThrow(id);
        if (order.userId !== userId) throw orderNotFound();
        const payment = await paymentClientApi.getByOrder(id, requestId);
        return { ...toOrderDto(order), payment };
    },

    async getManagementOrder(id: string, requestId: string) {
        const order = await getOrderOrThrow(id);
        const payment = await paymentClientApi.getByOrder(id, requestId);
        return { ...toOrderDto(order), payment };
    },

    async getServiceOrder(id: string) {
        const order = await orderRepository.findOrderById(id);
        if (!order) throw orderNotFound();
        return {
            id: order.id,
            orderCode: order.orderCode,
            userId: order.userId,
            status: order.status,
            totalAmount: order.totalAmount.toNumber(),
        };
    },

    async confirmOrder(id: string, requestId: string) {
        const order = await getOrderOrThrow(id);
        assertOrderTransition(order.status, "CONFIRMED");
        const payment = await getPaymentOrThrow(id, requestId);
        assertOrderPaymentAllowsConfirmation(payment);
        return toOrderDto(await transitionOrder(order, "CONFIRMED", { confirmedAt: new Date() }));
    },

    async shipOrder(id: string) {
        const order = await getOrderOrThrow(id);
        return toOrderDto(await transitionOrder(order, "SHIPPING", { shippedAt: new Date() }));
    },

    async completeOrder(id: string, requestId: string) {
        const order = await getOrderOrThrow(id);
        assertOrderTransition(order.status, "COMPLETED");
        assertOrderPaymentAllowsCompletion(await getPaymentOrThrow(id, requestId));
        return toOrderDto(await transitionOrder(order, "COMPLETED", { completedAt: new Date() }));
    },

    async cancelOrder(
        id: string,
        actor: { userId: string; role: "CUSTOMER" | "STAFF" | "ADMIN" },
        reason: string | undefined,
        requestId: string,
    ) {
        const order = await getOrderOrThrow(id);
        if (actor.role === "CUSTOMER" && order.userId !== actor.userId) throw orderNotFound();
        if (order.status === "CANCELLED") return toOrderDto(order);
        if (actor.role === "CUSTOMER" && order.status !== "PENDING") {
            throw new AppError(409, "INVALID_ORDER_STATUS", "Customers may cancel only pending orders");
        }
        if (actor.role === "CUSTOMER") {
            const payment = await paymentClientApi.getByOrder(id, requestId).catch(() => null);
            if (payment?.status === "PAID") {
                throw new AppError(
                    409,
                    "ORDER_ALREADY_PAID",
                    "Đơn hàng đã thanh toán. Nếu cần hủy và hoàn tiền, vui lòng liên hệ cửa hàng để được hỗ trợ.",
                );
            }
        }
        assertOrderTransition(order.status, "CANCELLED");

        const cancelledAt = new Date();
        const updateResult = await orderRepository.updateOrderIfStatus(id, [order.status], {
            status: "CANCELLED",
            cancelReason: reason ?? (actor.role === "CUSTOMER" ? "Cancelled by customer" : "Cancelled by management"),
            cancelledAt,
        });
        if (updateResult.count !== 1) {
            throw new AppError(409, "INVALID_ORDER_STATUS", "Order status changed before cancellation completed");
        }

        const failures: string[] = [];
        const attempt = async (step: string, operation: () => Promise<unknown>) => {
            try {
                await operation();
            } catch (error) {
                failures.push(step);
                logCompensationFailure(requestId, id, step, error);
            }
        };
        await attempt("stock-restore", () =>
            productClientApi.restoreStock(toStockItems(order.items.map((item) => ({
                supplierProductId: item.supplierProductId,
                quantity: item.quantity.toNumber(),
            }))), requestId));
        if (order.voucherId) {
            await attempt("voucher-release", () =>
                promotionClientApi.releaseVoucher(id, order.voucherId ?? undefined, requestId));
        }
        await attempt("payment-cancel", () => paymentClientApi.cancelByOrder(id, requestId));

        if (failures.length > 0) {
            throw new AppError(503, "SERVICE_UNAVAILABLE", "Order was cancelled but one or more downstream actions failed");
        }
        return toOrderDto(await getOrderOrThrow(id));
    },
};
