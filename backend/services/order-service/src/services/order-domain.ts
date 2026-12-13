import { AppError } from "@fruit-management/shared";
import { Prisma } from "../generated/prisma/client";
import type { OrderStatus } from "../generated/prisma/client";

export interface OrderLineAmountInput {
    supplierProductId: string;
    price: number;
    quantity: number;
    discountAmount: number;
}

export interface OrderLineAmount {
    supplierProductId: string;
    originalLineAmount: number;
    discountAmount: number;
    subTotal: number;
}

export interface OrderAmounts {
    lines: OrderLineAmount[];
    subTotal: number;
    productDiscountAmount: number;
    voucherDiscountAmount: number;
    shippingFee: number;
    totalAmount: number;
}

function toMoney(value: Prisma.Decimal): number {
    return value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).toNumber();
}

export function assertQuantityAllowed(quantity: number, allowDecimal: boolean): void {
    if (!Number.isFinite(quantity) || quantity <= 0 ||
        Number(quantity.toFixed(3)) !== quantity ||
        (!allowDecimal && !Number.isInteger(quantity))) {
        throw new AppError(400, "VALIDATION_ERROR", "Quantity is invalid for this product unit");
    }
}

export function calculateOrderAmounts(
    lineInputs: OrderLineAmountInput[],
    voucherDiscountAmount: number,
): OrderAmounts {
    const lines = lineInputs.map((line) => {
        const originalAmount = new Prisma.Decimal(line.price).mul(line.quantity);
        const discountAmount = new Prisma.Decimal(line.discountAmount);
        if (discountAmount.isNegative() || discountAmount.greaterThan(originalAmount)) {
            throw new AppError(502, "BAD_GATEWAY", "Promotion service returned an invalid item discount");
        }
        return {
            supplierProductId: line.supplierProductId,
            originalLineAmount: toMoney(originalAmount),
            discountAmount: toMoney(discountAmount),
            subTotal: toMoney(originalAmount.minus(discountAmount)),
        };
    });

    const subTotal = lines.reduce(
        (total, line) => total.plus(line.originalLineAmount),
        new Prisma.Decimal(0),
    );
    const productDiscountAmount = lines.reduce(
        (total, line) => total.plus(line.discountAmount),
        new Prisma.Decimal(0),
    );
    const merchandiseAfterProductDiscount = subTotal.minus(productDiscountAmount);
    const voucherDiscount = new Prisma.Decimal(voucherDiscountAmount);

    if (voucherDiscount.isNegative() || voucherDiscount.greaterThan(merchandiseAfterProductDiscount)) {
        throw new AppError(502, "BAD_GATEWAY", "Promotion service returned an invalid voucher discount");
    }

    const shippingFee = new Prisma.Decimal(0);
    const totalAmount = Prisma.Decimal.max(
        new Prisma.Decimal(0),
        merchandiseAfterProductDiscount.minus(voucherDiscount),
    ).plus(shippingFee);

    return {
        lines,
        subTotal: toMoney(subTotal),
        productDiscountAmount: toMoney(productDiscountAmount),
        voucherDiscountAmount: toMoney(voucherDiscount),
        shippingFee: toMoney(shippingFee),
        totalAmount: toMoney(totalAmount),
    };
}

const allowedTransitions: Record<OrderStatus, readonly OrderStatus[]> = {
    PENDING: ["CONFIRMED", "CANCELLED"],
    CONFIRMED: ["SHIPPING", "CANCELLED"],
    SHIPPING: ["COMPLETED"],
    COMPLETED: [],
    CANCELLED: [],
};

export function assertOrderTransition(current: OrderStatus, target: OrderStatus): void {
    if (!allowedTransitions[current].includes(target)) {
        throw new AppError(409, "INVALID_ORDER_STATUS", `Order cannot transition from ${current} to ${target}`);
    }
}

export function assertOrderPaymentAllowsConfirmation(
    payment: { method: "COD" | "STRIPE"; status: string } | null,
): void {
    if (!payment || (payment.method === "STRIPE" && payment.status !== "PAID") ||
        (payment.method === "COD" && payment.status !== "PENDING")) {
        throw new AppError(409, "INVALID_PAYMENT_STATUS", "Payment status does not allow order confirmation");
    }
}

export function assertOrderPaymentAllowsCompletion(
    payment: { status: string } | null,
): void {
    if (!payment || payment.status !== "PAID") {
        throw new AppError(409, "INVALID_PAYMENT_STATUS", "Payment must be paid before order completion");
    }
}
