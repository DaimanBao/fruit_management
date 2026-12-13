import { AppError, createInternalClient } from "@fruit-management/shared";
import { z } from "zod";
import { env } from "../config/env";

const orderClient = env.ORDER_SERVICE_URL
    ? createInternalClient({
        baseURL: env.ORDER_SERVICE_URL,
        internalApiKey: env.INTERNAL_API_KEY,
        timeout: env.INTERNAL_HTTP_TIMEOUT_MS,
    })
    : null;

const orderResponseSchema = z.object({
    success: z.literal(true),
    data: z.object({ userId: z.uuid() }),
});

export async function assertOrderBelongsToUser(orderId: string, userId: string): Promise<void> {
    if (!orderClient) {
        return;
    }

    const response = await orderClient.get<unknown>(`/internal/service/orders/${orderId}`);
    const parsedResponse = orderResponseSchema.safeParse(response.data);
    if (!parsedResponse.success) {
        throw new AppError(502, "BAD_GATEWAY", "Order Service returned an unexpected response");
    }

    if (parsedResponse.data.data.userId.toLowerCase() !== userId) {
        throw new AppError(404, "ORDER_NOT_FOUND", "Order not found");
    }
}
