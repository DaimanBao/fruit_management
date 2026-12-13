import { AppError } from "@fruit-management/shared";

export type PaymentMethodValue = "COD" | "STRIPE";
export type PaymentStatusValue =
    | "PENDING"
    | "PAID"
    | "FAILED"
    | "CANCELLED"
    | "REFUND_PENDING"
    | "REFUNDED";
export type OnlinePaymentOutcome = "SUCCESS" | "FAILED";

export interface PaymentState {
    method: PaymentMethodValue;
    status: PaymentStatusValue;
}

export type CancellationAction = "CANCEL" | "REQUEST_REFUND" | "NOOP";
export type RefundAction = "CONFIRM" | "NOOP";

export function assertCodCanBeConfirmed(payment: PaymentState): void {
    if (payment.method !== "COD" || payment.status !== "PENDING") {
        throw invalidPaymentStatus();
    }
}

export function assertStripePaymentCanBeCompleted(payment: PaymentState): void {
    if (payment.method !== "STRIPE" || payment.status !== "PENDING") {
        throw invalidPaymentStatus();
    }
}

export function resolveCancellationAction(payment: PaymentState): CancellationAction {
    if (payment.status === "CANCELLED" || payment.status === "REFUND_PENDING" || payment.status === "REFUNDED") {
        return "NOOP";
    }

    if (payment.status === "PENDING") {
        return "CANCEL";
    }

    if (payment.method === "STRIPE" && payment.status === "PAID") {
        return "REQUEST_REFUND";
    }

    throw invalidPaymentStatus();
}

export function resolveRefundAction(payment: PaymentState): RefundAction {
    if (payment.status === "REFUNDED") {
        return "NOOP";
    }

    if (payment.method !== "STRIPE" || (payment.status !== "REFUND_PENDING" && payment.status !== "PAID")) {
        throw invalidPaymentStatus();
    }
    return "CONFIRM";
}

export function assertIdempotentTransaction(
    existing: { paymentId: string; type: string; status: string },
    expected: { paymentId: string; type: string; status: string },
): void {
    if (existing.paymentId !== expected.paymentId ||
        existing.type !== expected.type ||
        existing.status !== expected.status) {
        throw new AppError(409, "IDEMPOTENCY_KEY_CONFLICT", "The idempotency key was already used for a different operation");
    }
}

export function getOnlinePaymentResult(outcome: OnlinePaymentOutcome) {
    if (outcome === "SUCCESS") {
        return { paymentStatus: "PAID" as const, transactionStatus: "SUCCESS" as const };
    }

    return { paymentStatus: "FAILED" as const, transactionStatus: "FAILED" as const };
}

function invalidPaymentStatus(): AppError {
    return new AppError(409, "INVALID_PAYMENT_STATUS", "Payment status does not allow this operation");
}
