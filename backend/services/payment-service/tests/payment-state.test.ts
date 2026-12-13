import assert from "node:assert/strict";
import test from "node:test";
import { AppError } from "@fruit-management/shared";
import {
    assertCodCanBeConfirmed,
    assertIdempotentTransaction,
    assertStripePaymentCanBeCompleted,
    getOnlinePaymentResult,
    resolveCancellationAction,
    resolveRefundAction,
} from "../src/utils/payment-state";

test("COD collection can only be confirmed while pending", () => {
    assert.doesNotThrow(() => assertCodCanBeConfirmed({ method: "COD", status: "PENDING" }));
    assert.throws(
        () => assertCodCanBeConfirmed({ method: "COD", status: "PAID" }),
        (error) => error instanceof AppError && error.errorCode === "INVALID_PAYMENT_STATUS",
    );
    assert.throws(
        () => assertCodCanBeConfirmed({ method: "STRIPE", status: "PENDING" }),
        (error) => error instanceof AppError && error.errorCode === "INVALID_PAYMENT_STATUS",
    );
});

test("Stripe outcomes map to the matching payment and transaction statuses", () => {
    assertStripePaymentCanBeCompleted({ method: "STRIPE", status: "PENDING" });
    assert.deepEqual(getOnlinePaymentResult("SUCCESS"), {
        paymentStatus: "PAID",
        transactionStatus: "SUCCESS",
    });
    assert.deepEqual(getOnlinePaymentResult("FAILED"), {
        paymentStatus: "FAILED",
        transactionStatus: "FAILED",
    });
    assert.throws(
        () => assertStripePaymentCanBeCompleted({ method: "STRIPE", status: "PAID" }),
        (error) => error instanceof AppError && error.errorCode === "INVALID_PAYMENT_STATUS",
    );
});

test("cancellation is idempotent for terminal and refund states", () => {
    assert.equal(resolveCancellationAction({ method: "COD", status: "PENDING" }), "CANCEL");
    assert.equal(resolveCancellationAction({ method: "STRIPE", status: "PAID" }), "REQUEST_REFUND");
    assert.equal(resolveCancellationAction({ method: "STRIPE", status: "CANCELLED" }), "NOOP");
    assert.equal(resolveCancellationAction({ method: "STRIPE", status: "REFUND_PENDING" }), "NOOP");
    assert.equal(resolveCancellationAction({ method: "STRIPE", status: "REFUNDED" }), "NOOP");
    assert.throws(
        () => resolveCancellationAction({ method: "COD", status: "PAID" }),
        (error) => error instanceof AppError && error.errorCode === "INVALID_PAYMENT_STATUS",
    );
});

test("refund confirmation is limited to Stripe payments awaiting or eligible for refund", () => {
    assert.equal(resolveRefundAction({ method: "STRIPE", status: "REFUND_PENDING" }), "CONFIRM");
    assert.equal(resolveRefundAction({ method: "STRIPE", status: "PAID" }), "CONFIRM");
    assert.equal(resolveRefundAction({ method: "STRIPE", status: "REFUNDED" }), "NOOP");
    assert.throws(
        () => resolveRefundAction({ method: "COD", status: "PAID" }),
        (error) => error instanceof AppError && error.errorCode === "INVALID_PAYMENT_STATUS",
    );
    assert.throws(
        () => resolveRefundAction({ method: "STRIPE", status: "FAILED" }),
        (error) => error instanceof AppError && error.errorCode === "INVALID_PAYMENT_STATUS",
    );
});

test("repeated idempotent operations accept the original transaction and reject key reuse", () => {
    const operation = { paymentId: "payment-1", type: "PAYMENT", status: "SUCCESS" };
    assert.doesNotThrow(() => assertIdempotentTransaction(operation, operation));
    assert.throws(
        () => assertIdempotentTransaction(operation, { ...operation, paymentId: "payment-2" }),
        (error) => error instanceof AppError && error.errorCode === "IDEMPOTENCY_KEY_CONFLICT",
    );
    assert.throws(
        () => assertIdempotentTransaction(operation, { ...operation, status: "FAILED" }),
        (error) => error instanceof AppError && error.errorCode === "IDEMPOTENCY_KEY_CONFLICT",
    );
});
