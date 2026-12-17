import { AppError, createPagination, hasPrismaErrorCode } from "@fruit-management/shared";
import { Prisma } from "../generated/prisma/client";
import { productClient } from "../clients/product.client";
import {
    promotionRepository,
    type ProductDiscountRecord,
    type VoucherWithRecentUsages,
} from "../repositories/promotion.repository";
import { calculateProductLineDiscount } from "../utils/promotion-calculation";
import type {
    CalculatePromotionsInput,
    CreateProductDiscountInput,
    CreateVoucherInput,
    ProductDiscountListQuery,
    PreviewVoucherInput,
    ReleaseVoucherInput,
    ReserveVoucherInput,
    UpdateProductDiscountInput,
    UpdateVoucherInput,
    VoucherListQuery,
} from "../validators/promotion.validator";

function missingResource(resource: string, errorCode: string): AppError {
    return new AppError(404, errorCode, `${resource} not found`);
}

function discountNotFound(): AppError {
    return missingResource("Product discount", "PRODUCT_DISCOUNT_NOT_FOUND");
}

function voucherNotFound(): AppError {
    return missingResource("Voucher", "VOUCHER_NOT_FOUND");
}

function assertCodeIsAvailable(
    existing: { isActive: boolean; deletedAt: Date | null } | null,
    resource: "product discount" | "voucher",
): void {
    if (!existing) return;

    const code = resource === "voucher" ? "VOUCHER" : "PRODUCT_DISCOUNT";
    if (existing.deletedAt) {
        throw new AppError(409, `${code}_CODE_DELETED`, `A soft-deleted ${resource} uses this code; restore it instead`);
    }
    if (!existing.isActive) {
        throw new AppError(409, `${code}_CODE_INACTIVE`, `An inactive ${resource} uses this code; reactivate it instead`);
    }
    throw new AppError(409, `${code}_CODE_ALREADY_ACTIVE`, `An active ${resource} already uses this code`);
}

async function withDuplicateCodeConflict<T>(operation: () => Promise<T>, resource: string): Promise<T> {
    try {
        return await operation();
    } catch (error) {
        if (hasPrismaErrorCode(error, "P2002")) {
            throw new AppError(409, "DUPLICATE_CODE", `A ${resource} with this code already exists`);
        }
        throw error;
    }
}

function toProductDiscountDto(discount: ProductDiscountRecord) {
    return {
        id: discount.id,
        code: discount.code,
        name: discount.name,
        description: discount.description,
        discountPercent: discount.discountPercent.toNumber(),
        applyToAll: discount.applyToAll,
        supplierProductIds: discount.applyToAll
            ? []
            : discount.items.map((item) => item.supplierProductId),
        startAt: discount.startAt,
        endAt: discount.endAt,
        isActive: discount.isActive,
        createdAt: discount.createdAt,
        updatedAt: discount.updatedAt,
        deletedAt: discount.deletedAt,
    };
}

function toVoucherDto(
    voucher: VoucherWithRecentUsages,
    usedCount: number,
    userUsedCount?: number,
) {
    return {
        id: voucher.id,
        code: voucher.code,
        name: voucher.name,
        description: voucher.description,
        discountAmount: voucher.discountAmount.toNumber(),
        minOrderAmount: voucher.minOrderAmount.toNumber(),
        usageLimit: voucher.usageLimit,
        perUserLimit: voucher.perUserLimit,
        startAt: voucher.startAt,
        endAt: voucher.endAt,
        isActive: voucher.isActive,
        createdAt: voucher.createdAt,
        updatedAt: voucher.updatedAt,
        deletedAt: voucher.deletedAt,
        usedCount,
        remainingUses: Math.max(0, voucher.usageLimit - usedCount),
        ...(userUsedCount === undefined
            ? {}
            : {
                userUsedCount,
                remainingUserUses: Math.max(0, voucher.perUserLimit - userUsedCount),
                isUsedByUser: userUsedCount > 0,
            }),
        usages: voucher.usages.map((usage) => ({
            id: usage.id,
            userId: usage.userId,
            orderId: usage.orderId,
            discountAmount: usage.discountAmount.toNumber(),
            status: usage.status,
            createdAt: usage.createdAt,
            releasedAt: usage.releasedAt,
        })),
    };
}

function validateDateRange(startAt: Date, endAt: Date): void {
    if (startAt >= endAt) {
        throw new AppError(400, "INVALID_DATE_RANGE", "startAt must be earlier than endAt");
    }
}

function ensureNoCampaignOverlap(
    overlap: { code: string } | null,
): void {
    if (overlap) {
        throw new AppError(
            409,
            "DISCOUNT_CAMPAIGN_OVERLAP",
            `The time range overlaps active product discount ${overlap.code}`,
        );
    }
}

async function ensureSupplierProductsExist(ids: string[]): Promise<void> {
    if (!ids.length) return;
    const uniqueIds = [...new Set(ids)];
    const products = await productClient.getBatchProducts(uniqueIds);
    const foundIds = new Set(products.map((product) => product.id));
    const missingIds = uniqueIds.filter((id) => !foundIds.has(id));
    if (missingIds.length) {
        throw new AppError(404, "SUPPLIER_PRODUCT_NOT_FOUND", "One or more supplier products do not exist");
    }
}

function assertVoucherIsActive(voucher: {
    isActive: boolean;
    deletedAt: Date | null;
    startAt: Date;
    endAt: Date;
}, now: Date): void {
    if (!voucher.isActive || voucher.deletedAt !== null) throw voucherNotFound();
    if (voucher.startAt > now || voucher.endAt <= now) {
        throw new AppError(400, "VOUCHER_EXPIRED", "Voucher is outside its validity period");
    }
}

async function getAvailableItems(
    items: CalculatePromotionsInput["items"],
    useProductServicePrice: boolean,
) {
    const ids = [...new Set(items.map((item) => item.supplierProductId))];
    const products = await productClient.getBatchProducts(ids);
    const productsById = new Map(products.map((product) => [product.id, product]));
    const missingIds = ids.filter((id) => !productsById.has(id));
    if (missingIds.length) {
        throw new AppError(404, "SUPPLIER_PRODUCT_NOT_FOUND", "One or more supplier products do not exist");
    }

    return items.map((item) => {
        const product = productsById.get(item.supplierProductId);
        if (!product?.isAvailable) {
            throw new AppError(409, "SUPPLIER_PRODUCT_UNAVAILABLE", "One or more supplier products are unavailable");
        }
        return { ...item, unitPrice: useProductServicePrice ? product.price : item.unitPrice };
    });
}

function buildDiscountUpdateData(input: UpdateProductDiscountInput): Prisma.ProductDiscountUncheckedUpdateInput {
    const data: Prisma.ProductDiscountUncheckedUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.description !== undefined) data.description = input.description;
    if (input.discountPercent !== undefined) data.discountPercent = new Prisma.Decimal(input.discountPercent);
    if (input.applyToAll !== undefined) data.applyToAll = input.applyToAll;
    if (input.startAt !== undefined) data.startAt = input.startAt;
    if (input.endAt !== undefined) data.endAt = input.endAt;
    if (input.isActive !== undefined) data.isActive = input.isActive;
    return data;
}

function buildVoucherUpdateData(input: UpdateVoucherInput): Prisma.VoucherUncheckedUpdateInput {
    const data: Prisma.VoucherUncheckedUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.description !== undefined) data.description = input.description;
    if (input.discountAmount !== undefined) data.discountAmount = new Prisma.Decimal(input.discountAmount);
    if (input.minOrderAmount !== undefined) data.minOrderAmount = new Prisma.Decimal(input.minOrderAmount);
    if (input.usageLimit !== undefined) data.usageLimit = input.usageLimit;
    if (input.perUserLimit !== undefined) data.perUserLimit = input.perUserLimit;
    if (input.startAt !== undefined) data.startAt = input.startAt;
    if (input.endAt !== undefined) data.endAt = input.endAt;
    if (input.isActive !== undefined) data.isActive = input.isActive;
    return data;
}

async function calculatePromotions(
    input: CalculatePromotionsInput,
    items: Awaited<ReturnType<typeof getAvailableItems>>,
    now: Date,
) {
    const discount = await promotionRepository.findActiveProductDiscount(now);
    const discountPercent = discount?.discountPercent.toNumber() ?? 0;
    const discountedItems = items.map((item) => {
        const applies = Boolean(discount && (
            discount.applyToAll ||
            discount.items.some((discountItem) => discountItem.supplierProductId === item.supplierProductId)
        ));
        const line = applies
            ? calculateProductLineDiscount(item.unitPrice, item.quantity, discountPercent)
            : calculateProductLineDiscount(item.unitPrice, item.quantity, 0);
        return {
            supplierProductId: item.supplierProductId,
            unitPrice: item.unitPrice,
            quantity: item.quantity,
            originalLineAmount: line.originalLineAmount,
            discountAmount: line.discountAmount,
            finalLineAmount: line.finalLineAmount,
        };
    });
    const merchandiseAfterProductDiscount = discountedItems.reduce(
        (total, item) => total.plus(item.finalLineAmount),
        new Prisma.Decimal(0),
    ).toNumber();
    const productDiscountAmount = discountedItems.reduce(
        (total, item) => total.plus(item.discountAmount),
        new Prisma.Decimal(0),
    ).toNumber();

    if (!input.voucherCode) {
        return {
            itemDiscounts: discountedItems,
            productDiscountAmount,
            voucher: null,
            voucherDiscountAmount: 0,
            finalMerchandiseAmount: merchandiseAfterProductDiscount,
        };
    }

    const voucher = await promotionRepository.findVoucherForCalculation(input.voucherCode);
    if (!voucher || !voucher.isActive || voucher.deletedAt !== null) {
        throw new AppError(404, "VOUCHER_NOT_FOUND", "Voucher not found");
    }
    assertVoucherIsActive(voucher, now);

    const [usedCount, userUsedCount] = await Promise.all([
        promotionRepository.countActiveVoucherUsages(voucher.id),
        promotionRepository.countActiveVoucherUsages(voucher.id, input.userId),
    ]);
    if (usedCount >= voucher.usageLimit) {
        throw new AppError(409, "VOUCHER_USAGE_LIMIT_REACHED", "Voucher usage limit has been reached");
    }
    if (userUsedCount >= voucher.perUserLimit) {
        throw new AppError(409, "VOUCHER_USER_LIMIT_REACHED", "Your voucher usage limit has been reached");
    }

    const remainingAmount = new Prisma.Decimal(merchandiseAfterProductDiscount);
    if (remainingAmount.lessThan(voucher.minOrderAmount)) {
        throw new AppError(400, "VOUCHER_MIN_ORDER_NOT_MET", "Minimum merchandise amount for this voucher was not met");
    }
    const appliedVoucherDiscount = Prisma.Decimal.min(voucher.discountAmount, remainingAmount).toNumber();

    return {
        itemDiscounts: discountedItems,
        productDiscountAmount,
        voucher: {
            voucherId: voucher.id,
            voucherCode: voucher.code,
            voucherDiscountAmount: appliedVoucherDiscount,
        },
        voucherDiscountAmount: appliedVoucherDiscount,
        finalMerchandiseAmount: Math.max(0, merchandiseAfterProductDiscount - appliedVoucherDiscount),
    };
}

export const promotionService = {
    async getActiveDiscount(now = new Date()) {
        const discount = await promotionRepository.findActiveProductDiscount(now);
        return discount ? toProductDiscountDto(discount) : null;
    },

    async listPublicVouchers(query: VoucherListQuery, userId?: string, now = new Date()) {
        const vouchers = await promotionRepository.listPublicVouchers(now);
        const voucherIds = vouchers.map((voucher) => voucher.id);
        const [usageCounts, userUsageCounts] = await Promise.all([
            promotionRepository.countActiveVoucherUsagesByVoucherIds(voucherIds),
            userId
                ? promotionRepository.countActiveVoucherUsagesByVoucherIds(voucherIds, userId)
                : Promise.resolve(new Map<string, number>()),
        ]);
        const available = vouchers.filter((voucher) =>
            (usageCounts.get(voucher.id) ?? 0) < voucher.usageLimit);
        const totalItems = available.length;
        const items = available
            .slice((query.page - 1) * query.limit, query.page * query.limit)
            .map((voucher) => ({
                id: voucher.id,
                code: voucher.code,
                name: voucher.name,
                description: voucher.description,
                discountAmount: voucher.discountAmount.toNumber(),
                minOrderAmount: voucher.minOrderAmount.toNumber(),
                usageLimit: voucher.usageLimit,
                perUserLimit: voucher.perUserLimit,
                startAt: voucher.startAt,
                endAt: voucher.endAt,
                usedCount: usageCounts.get(voucher.id) ?? 0,
                remainingUses: Math.max(0, voucher.usageLimit - (usageCounts.get(voucher.id) ?? 0)),
                ...(userId
                    ? {
                        userUsedCount: userUsageCounts.get(voucher.id) ?? 0,
                        remainingUserUses: Math.max(
                            0,
                            voucher.perUserLimit - (userUsageCounts.get(voucher.id) ?? 0),
                        ),
                        isUsedByUser: (userUsageCounts.get(voucher.id) ?? 0) > 0,
                    }
                    : {}),
            }));

        return {
            items,
            pagination: createPagination(query.page, query.limit, totalItems),
        };
    },

    async previewVoucher(userId: string, input: PreviewVoucherInput) {
        const calculationInput = { ...input, userId };
        const items = await getAvailableItems(calculationInput.items, true);
        return calculatePromotions(calculationInput, items, new Date());
    },

    async calculatePromotions(input: CalculatePromotionsInput) {
        const items = await getAvailableItems(input.items, false);
        return calculatePromotions(input, items, new Date());
    },

    async listProductDiscounts(query: ProductDiscountListQuery) {
        const [discounts, totalItems] = await promotionRepository.listProductDiscounts(query);
        return {
            items: discounts.map(toProductDiscountDto),
            pagination: createPagination(query.page, query.limit, totalItems),
        };
    },

    async getProductDiscount(id: string) {
        const discount = await promotionRepository.findProductDiscountById(id);
        if (!discount) throw discountNotFound();
        return toProductDiscountDto(discount);
    },

    async createProductDiscount(input: CreateProductDiscountInput) {
        validateDateRange(input.startAt, input.endAt);
        const ids = input.applyToAll ? [] : input.supplierProductIds ?? [];
        await ensureSupplierProductsExist(ids);
        assertCodeIsAvailable(await promotionRepository.findProductDiscountByCode(input.code), "product discount");

        return withDuplicateCodeConflict(() => promotionRepository.transaction(async (transaction) => {
            await promotionRepository.lockProductDiscountCampaigns(transaction);
            if (input.isActive) {
                ensureNoCampaignOverlap(await promotionRepository.findOverlappingProductDiscount(
                    transaction,
                    input.startAt,
                    input.endAt,
                ));
            }
            const discount = await promotionRepository.createProductDiscount(transaction, {
                code: input.code,
                name: input.name,
                description: input.description ?? null,
                discountPercent: new Prisma.Decimal(input.discountPercent),
                applyToAll: input.applyToAll,
                startAt: input.startAt,
                endAt: input.endAt,
                isActive: input.isActive,
            });
            if (ids.length) {
                await promotionRepository.createProductDiscountItems(transaction, discount.id, ids);
            }
            const created = await promotionRepository.findProductDiscountInTransaction(transaction, discount.id);
            if (!created) throw discountNotFound();
            return toProductDiscountDto(created);
        }), "product discount");
    },

    async updateProductDiscount(id: string, input: UpdateProductDiscountInput) {
        const initial = await promotionRepository.findProductDiscountById(id);
        if (!initial || initial.deletedAt !== null) throw discountNotFound();
        const supplierProductIds = input.supplierProductIds;
        if (supplierProductIds) await ensureSupplierProductsExist(supplierProductIds);

        return withDuplicateCodeConflict(() => promotionRepository.transaction(async (transaction) => {
            await promotionRepository.lockProductDiscountCampaigns(transaction);
            const current = await promotionRepository.findProductDiscountInTransaction(transaction, id);
            if (!current || current.deletedAt !== null) throw discountNotFound();

            const startAt = input.startAt ?? current.startAt;
            const endAt = input.endAt ?? current.endAt;
            validateDateRange(startAt, endAt);
            const isActive = input.isActive ?? current.isActive;
            const applyToAll = input.applyToAll ?? current.applyToAll;
            let itemIds = current.items.map((item) => item.supplierProductId);

            if (applyToAll) {
                itemIds = [];
            } else if (supplierProductIds !== undefined) {
                if (current.applyToAll && input.applyToAll !== false) {
                    throw new AppError(
                        400,
                        "DISCOUNT_APPLY_TO_ALL_CONFLICT",
                        "Set applyToAll to false when assigning supplier products",
                    );
                }
                itemIds = supplierProductIds;
            }
            if (!applyToAll && !itemIds.length) {
                throw new AppError(
                    400,
                    "DISCOUNT_PRODUCTS_REQUIRED",
                    "At least one supplier product is required when applyToAll is false",
                );
            }

            if (isActive) {
                ensureNoCampaignOverlap(await promotionRepository.findOverlappingProductDiscount(
                    transaction,
                    startAt,
                    endAt,
                    id,
                ));
            }
            const updated = await promotionRepository.updateProductDiscount(
                transaction,
                id,
                buildDiscountUpdateData(input),
            );
            if (applyToAll !== current.applyToAll || supplierProductIds !== undefined) {
                await promotionRepository.replaceProductDiscountItems(transaction, id, itemIds);
            }
            const refreshed = await promotionRepository.findProductDiscountInTransaction(transaction, updated.id);
            if (!refreshed) throw discountNotFound();
            return toProductDiscountDto(refreshed);
        }), "product discount");
    },

    async deleteProductDiscount(id: string) {
        await promotionRepository.transaction(async (transaction) => {
            await promotionRepository.lockProductDiscountCampaigns(transaction);
            const existing = await promotionRepository.findProductDiscountInTransaction(transaction, id);
            if (!existing || existing.deletedAt !== null) throw discountNotFound();
            await promotionRepository.softDeleteProductDiscount(transaction, id, new Date());
        });
    },

    async restoreProductDiscount(id: string) {
        const initial = await promotionRepository.findProductDiscountById(id);
        if (!initial) throw discountNotFound();
        if (initial.deletedAt === null) {
            throw new AppError(409, "PRODUCT_DISCOUNT_NOT_DELETED", "Product discount is not soft-deleted");
        }
        const supplierProductIds = initial.applyToAll
            ? []
            : initial.items.map((item) => item.supplierProductId);
        if (supplierProductIds.length) await ensureSupplierProductsExist(supplierProductIds);

        return promotionRepository.transaction(async (transaction) => {
            await promotionRepository.lockProductDiscountCampaigns(transaction);
            const existing = await promotionRepository.findProductDiscountInTransaction(transaction, id);
            if (!existing) throw discountNotFound();
            if (existing.deletedAt === null) {
                throw new AppError(409, "PRODUCT_DISCOUNT_NOT_DELETED", "Product discount is not soft-deleted");
            }
            validateDateRange(existing.startAt, existing.endAt);
            if (!existing.applyToAll && existing.items.length === 0) {
                throw new AppError(409, "DISCOUNT_PRODUCTS_REQUIRED", "Product discount has no supplier products");
            }
            if (!existing.applyToAll && (
                existing.items.length !== supplierProductIds.length ||
                existing.items.some((item) => !supplierProductIds.includes(item.supplierProductId))
            )) {
                throw new AppError(
                    409,
                    "PRODUCT_DISCOUNT_CHANGED",
                    "Product discount changed during restoration; retry the request",
                );
            }
            ensureNoCampaignOverlap(await promotionRepository.findOverlappingProductDiscount(
                transaction,
                existing.startAt,
                existing.endAt,
                id,
            ));
            if (existing.applyToAll && existing.items.length) {
                await promotionRepository.replaceProductDiscountItems(transaction, id, []);
            }
            const restored = await promotionRepository.restoreProductDiscount(transaction, id);
            return toProductDiscountDto(restored);
        });
    },

    async listVouchers(query: VoucherListQuery) {
        const [vouchers, totalItems] = await promotionRepository.listManagementVouchers(query);
        const ids = vouchers.map((voucher) => voucher.id);
        const usageCounts = await promotionRepository.countActiveVoucherUsagesByVoucherIds(ids);
        return {
            items: vouchers.map((voucher) => {
                const usedCount = usageCounts.get(voucher.id) ?? 0;
                return {
                    ...voucher,
                    discountAmount: voucher.discountAmount.toNumber(),
                    minOrderAmount: voucher.minOrderAmount.toNumber(),
                    usedCount,
                    remainingUses: Math.max(0, voucher.usageLimit - usedCount),
                };
            }),
            pagination: createPagination(query.page, query.limit, totalItems),
        };
    },

    async getVoucher(id: string) {
        const voucher = await promotionRepository.findVoucherById(id);
        if (!voucher) throw voucherNotFound();
        const usedCount = await promotionRepository.countActiveVoucherUsages(voucher.id);
        return toVoucherDto(voucher, usedCount);
    },

    async createVoucher(input: CreateVoucherInput) {
        validateDateRange(input.startAt, input.endAt);
        assertCodeIsAvailable(await promotionRepository.findVoucherByCode(input.code), "voucher");
        return withDuplicateCodeConflict(async () => {
            const voucher = await promotionRepository.createVoucher({
                code: input.code,
                name: input.name,
                description: input.description ?? null,
                discountAmount: new Prisma.Decimal(input.discountAmount),
                minOrderAmount: new Prisma.Decimal(input.minOrderAmount),
                usageLimit: input.usageLimit,
                perUserLimit: input.perUserLimit,
                startAt: input.startAt,
                endAt: input.endAt,
                isActive: input.isActive,
            });
            return {
                ...voucher,
                discountAmount: voucher.discountAmount.toNumber(),
                minOrderAmount: voucher.minOrderAmount.toNumber(),
                usedCount: 0,
                remainingUses: voucher.usageLimit,
            };
        }, "voucher");
    },

    async updateVoucher(id: string, input: UpdateVoucherInput) {
        return promotionRepository.transaction(async (transaction) => {
            const lockedRows = await promotionRepository.lockVoucher(transaction, id);
            if (!lockedRows.length) throw voucherNotFound();
            const current = await promotionRepository.findVoucherInTransaction(transaction, id);
            if (!current || current.deletedAt !== null) throw voucherNotFound();

            const startAt = input.startAt ?? current.startAt;
            const endAt = input.endAt ?? current.endAt;
            validateDateRange(startAt, endAt);
            const usageLimit = input.usageLimit ?? current.usageLimit;
            const perUserLimit = input.perUserLimit ?? current.perUserLimit;
            if (perUserLimit > usageLimit) {
                throw new AppError(400, "INVALID_VOUCHER_LIMITS", "perUserLimit must not exceed usageLimit");
            }

            const updated = await promotionRepository.updateVoucherInTransaction(
                transaction,
                id,
                buildVoucherUpdateData(input),
            );
            const usedCount = await promotionRepository.countActiveVoucherUsagesInTransaction(transaction, id);
            return {
                ...updated,
                discountAmount: updated.discountAmount.toNumber(),
                minOrderAmount: updated.minOrderAmount.toNumber(),
                usedCount,
                remainingUses: Math.max(0, updated.usageLimit - usedCount),
            };
        });
    },

    async deleteVoucher(id: string) {
        const result = await promotionRepository.softDeleteVoucher(id, new Date());
        if (!result.count) throw voucherNotFound();
    },

    async restoreVoucher(id: string) {
        return promotionRepository.transaction(async (transaction) => {
            const lockedRows = await promotionRepository.lockVoucher(transaction, id);
            if (!lockedRows.length) throw voucherNotFound();
            const current = await promotionRepository.findVoucherInTransaction(transaction, id);
            if (!current) throw voucherNotFound();
            if (current.deletedAt === null) {
                throw new AppError(409, "VOUCHER_NOT_DELETED", "Voucher is not soft-deleted");
            }
            validateDateRange(current.startAt, current.endAt);

            const restored = await promotionRepository.restoreVoucherInTransaction(transaction, id);
            const usedCount = await promotionRepository.countActiveVoucherUsagesInTransaction(transaction, id);
            return {
                ...restored,
                discountAmount: restored.discountAmount.toNumber(),
                minOrderAmount: restored.minOrderAmount.toNumber(),
                usedCount,
                remainingUses: Math.max(0, restored.usageLimit - usedCount),
            };
        });
    },

    async reserveVoucher(input: ReserveVoucherInput) {
        return promotionRepository.transaction(async (transaction) => {
            await promotionRepository.lockVoucherReservationForOrder(transaction, input.orderId);
            const lockedRows = await promotionRepository.lockVoucher(transaction, input.voucherId);
            if (!lockedRows.length) throw voucherNotFound();
            const voucher = await promotionRepository.findVoucherInTransaction(transaction, input.voucherId);
            if (!voucher) throw voucherNotFound();

            const existingUsage = await promotionRepository.findVoucherUsageForOrder(
                transaction,
                input.voucherId,
                input.orderId,
            );
            if (existingUsage) {
                if (existingUsage.status === "ACTIVE" && existingUsage.userId === input.userId) {
                    return {
                        id: existingUsage.id,
                        voucherId: existingUsage.voucherId,
                        userId: existingUsage.userId,
                        orderId: existingUsage.orderId,
                        discountAmount: existingUsage.discountAmount.toNumber(),
                        status: existingUsage.status,
                    };
                }
                throw new AppError(409, "VOUCHER_RESERVATION_CONFLICT", "Voucher usage already exists for this order");
            }

            const existingOrderUsage = await promotionRepository.findActiveVoucherUsageForOrder(
                transaction,
                input.orderId,
            );
            if (existingOrderUsage) {
                throw new AppError(409, "VOUCHER_ALREADY_APPLIED_TO_ORDER", "An active voucher is already reserved for this order");
            }

            const now = new Date();
            assertVoucherIsActive(voucher, now);
            if (new Prisma.Decimal(input.discountAmount).greaterThan(voucher.discountAmount)) {
                throw new AppError(400, "INVALID_VOUCHER_DISCOUNT_AMOUNT", "Reserved discount exceeds voucher amount");
            }
            const [usedCount, userUsedCount] = await Promise.all([
                promotionRepository.countActiveVoucherUsagesInTransaction(transaction, voucher.id),
                promotionRepository.countActiveVoucherUsagesInTransaction(transaction, voucher.id, input.userId),
            ]);
            if (usedCount >= voucher.usageLimit) {
                throw new AppError(409, "VOUCHER_USAGE_LIMIT_REACHED", "Voucher usage limit has been reached");
            }
            if (userUsedCount >= voucher.perUserLimit) {
                throw new AppError(409, "VOUCHER_USER_LIMIT_REACHED", "Your voucher usage limit has been reached");
            }

            const usage = await promotionRepository.createVoucherUsage(transaction, {
                voucherId: voucher.id,
                userId: input.userId,
                orderId: input.orderId,
                discountAmount: new Prisma.Decimal(input.discountAmount),
                status: "ACTIVE",
            });
            return {
                id: usage.id,
                voucherId: usage.voucherId,
                userId: usage.userId,
                orderId: usage.orderId,
                discountAmount: usage.discountAmount.toNumber(),
                status: usage.status,
            };
        });
    },

    async releaseVoucher(input: ReleaseVoucherInput) {
        return promotionRepository.transaction(async (transaction) => {
            await promotionRepository.lockVoucherReservationForOrder(transaction, input.orderId);
            const currentUsages = await promotionRepository.listActiveVoucherUsagesForOrder(
                transaction,
                input.orderId,
                input.voucherId,
            );
            for (const usage of currentUsages) {
                await promotionRepository.lockVoucher(transaction, usage.voucherId);
            }
            const result = await promotionRepository.releaseVoucherUsages(
                transaction,
                input.orderId,
                input.voucherId,
                new Date(),
            );
            return { releasedCount: result.count };
        });
    },
};
