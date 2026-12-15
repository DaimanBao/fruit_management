import assert from "node:assert/strict";
import test from "node:test";
import { AppError } from "@fruit-management/shared";
import { numericValue } from "../src/clients/internal-response";
import {
    assertOrderPaymentAllowsCompletion,
    assertOrderPaymentAllowsConfirmation,
    assertOrderTransition,
    assertQuantityAllowed,
    calculateOrderAmounts,
} from "../src/services/order-domain";
import { idempotencyKeyHeader } from "../src/validators/order.validator";

test("calculates item, product, voucher, and final order amounts", () => {
    const amounts = calculateOrderAmounts([
        { supplierProductId: "product-1", price: 100, quantity: 2, discountAmount: 10 },
        { supplierProductId: "product-2", price: 50, quantity: 1, discountAmount: 0 },
    ], 20);

    assert.deepEqual(amounts, {
        lines: [
            { supplierProductId: "product-1", originalLineAmount: 200, discountAmount: 10, subTotal: 190 },
            { supplierProductId: "product-2", originalLineAmount: 50, discountAmount: 0, subTotal: 50 },
        ],
        subTotal: 250,
        productDiscountAmount: 10,
        voucherDiscountAmount: 20,
        shippingFee: 0,
        totalAmount: 220,
    });
});

test("rejects fractional quantities for units that do not allow decimals", () => {
    assert.throws(
        () => assertQuantityAllowed(1.25, false),
        (error: unknown) => error instanceof AppError && error.errorCode === "VALIDATION_ERROR",
    );
    assert.doesNotThrow(() => assertQuantityAllowed(1.25, true));
    assert.doesNotThrow(() => assertQuantityAllowed(2, false));
});

test("allows only the declared order state transitions", () => {
    assert.doesNotThrow(() => assertOrderTransition("PENDING", "CONFIRMED"));
    assert.doesNotThrow(() => assertOrderTransition("CONFIRMED", "SHIPPING"));
    assert.doesNotThrow(() => assertOrderTransition("SHIPPING", "COMPLETED"));
    assert.doesNotThrow(() => assertOrderTransition("CONFIRMED", "CANCELLED"));
    assert.throws(
        () => assertOrderTransition("PENDING", "SHIPPING"),
        (error: unknown) => error instanceof AppError && error.errorCode === "INVALID_ORDER_STATUS",
    );
});

test("checks payment state before confirmation and completion", () => {
    assert.doesNotThrow(() => assertOrderPaymentAllowsConfirmation({ method: "STRIPE", status: "PAID" }));
    assert.doesNotThrow(() => assertOrderPaymentAllowsConfirmation({ method: "COD", status: "PENDING" }));
    assert.throws(
        () => assertOrderPaymentAllowsConfirmation({ method: "STRIPE", status: "PENDING" }),
        (error: unknown) => error instanceof AppError && error.errorCode === "INVALID_PAYMENT_STATUS",
    );
    assert.doesNotThrow(() => assertOrderPaymentAllowsCompletion({ status: "PAID" }));
    assert.throws(
        () => assertOrderPaymentAllowsCompletion({ status: "PENDING" }),
        (error: unknown) => error instanceof AppError && error.errorCode === "INVALID_PAYMENT_STATUS",
    );
});

test("parses decimal values from internal APIs without treating null as zero", () => {
    assert.equal(numericValue.parse("125.50"), 125.5);
    assert.equal(numericValue.safeParse(null).success, false);
});

test("accepts only well-formed checkout idempotency keys", () => {
    assert.equal(idempotencyKeyHeader.safeParse("checkout-key-1").success, true);
    assert.equal(idempotencyKeyHeader.safeParse("short").success, false);
    assert.equal(idempotencyKeyHeader.safeParse("invalid key").success, false);
    assert.equal(idempotencyKeyHeader.safeParse("x".repeat(129)).success, false);
});
