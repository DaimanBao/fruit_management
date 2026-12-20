import { AppError, createInternalClient } from "@fruit-management/shared";
import { z } from "zod";
import { env } from "../config/env";
import { numericValue, parseInternalData } from "./internal-response";

const paymentClient = createInternalClient({
    baseURL: env.PAYMENT_SERVICE_URL,
    internalApiKey: env.INTERNAL_API_KEY,
    timeout: env.INTERNAL_HTTP_TIMEOUT_MS,
});

const paymentSchema = z.object({
    id: z.uuid(),
    orderId: z.uuid(),
    method: z.enum(["COD", "STRIPE"]),
    status: z.enum(["PENDING", "PAID", "FAILED", "CANCELLED", "REFUND_PENDING", "REFUNDED"]),
    amount: numericValue,
    currency: z.string(),
    transactions: z.array(z.unknown()).optional(),
}).passthrough();

const emptyResponseSchema = z.null();

export type PaymentSnapshot = z.infer<typeof paymentSchema>;

export const paymentClientApi = {
    async create(
        input: { orderId: string; method: "COD" | "STRIPE"; amount: number; currency: "VND" },
        requestId: string,
    ): Promise<PaymentSnapshot> {
        const response = await paymentClient.post("/internal/service/payments", input, {
            headers: { "x-request-id": requestId },
        });
        return parseInternalData(response.data, paymentSchema);
    },

    async getByOrder(orderId: string, requestId: string): Promise<PaymentSnapshot | null> {
        try {
            const response = await paymentClient.get(`/internal/service/payments/by-order/${orderId}`, {
                headers: { "x-request-id": requestId },
            });
            return parseInternalData(response.data, paymentSchema);
        } catch (error) {
            if (error instanceof AppError && error.statusCode === 404) return null;
            throw error;
        }
    },

    async cancelByOrder(orderId: string, requestId: string): Promise<void> {
        try {
            const response = await paymentClient.post(
                `/internal/service/payments/by-order/${orderId}/cancel`,
                {},
                { headers: { "x-request-id": requestId } },
            );
            parseInternalData(response.data, paymentSchema);
        } catch (error) {
            if (error instanceof AppError && error.statusCode === 404) return;
            throw error;
        }
    },
};
