import { z } from "zod";

const uuid = z.uuid().transform((id) => id.toLowerCase());
const positiveInteger = z.string().regex(/^[0-9]+$/).transform(Number).pipe(z.int().positive());
const money = z.number().finite().positive().refine(
    (value) => Number(value.toFixed(2)) === value && Number.isSafeInteger(Math.round(value * 100)),
);
const paymentMethods = ["COD", "STRIPE"] as const;
const paymentStatuses = ["PENDING", "PAID", "FAILED", "CANCELLED", "REFUND_PENDING", "REFUNDED"] as const;

const pageFields = {
    page: positiveInteger.default(1),
    limit: positiveInteger.pipe(z.int().max(100)).default(20),
};

export const paymentIdParams = z.strictObject({ id: uuid });
export const orderIdParams = z.strictObject({ orderId: uuid });

export const createPaymentBody = z.strictObject({
    orderId: uuid,
    method: z.enum(paymentMethods),
    amount: money,
    currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).default("VND"),
});

export const paymentListQuery = z.strictObject({
    ...pageFields,
    status: z.enum(paymentStatuses).optional(),
    method: z.enum(paymentMethods).optional(),
    orderId: uuid.optional(),
}).refine(({ page, limit }) => Number.isSafeInteger((page - 1) * limit));

export const simulatedPaymentBody = z.strictObject({
    outcome: z.enum(["SUCCESS", "FAILED"]),
    providerTransactionId: z.string().trim().min(1).max(255).optional(),
});

export const providerCallbackBody = z.strictObject({
    orderId: uuid,
    providerTransactionId: z.string().trim().min(1).max(255),
    outcome: z.enum(["SUCCESS", "FAILED"]),
});

export const verifyStripeBody = z.strictObject({
    sessionId: z.string().trim().min(1).max(255),
});

export type CreatePaymentInput = z.output<typeof createPaymentBody>;
export type PaymentListQuery = z.output<typeof paymentListQuery>;
export type SimulatedPaymentInput = z.output<typeof simulatedPaymentBody>;
export type ProviderCallbackInput = z.output<typeof providerCallbackBody>;
