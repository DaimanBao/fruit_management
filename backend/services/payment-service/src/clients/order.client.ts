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

const orderItemSchema = z.object({
    productName: z.string().optional(),
    name: z.string().optional(),
    quantity: z.number().int().positive(),
    unitPrice: z.union([z.number(), z.string()]).transform(Number),
});

const orderResponseSchema = z.object({
    success: z.literal(true),
    data: z.object({
        userId: z.uuid(),
        discountAmount: z.union([z.number(), z.string()]).transform(Number).optional(),
        items: z.array(orderItemSchema).optional(),
    }),
});

export interface OrderPaymentDetails {
    userId: string;
    discountAmount: number;
    items: Array<{ name: string; quantity: number; unitPrice: number }>;
}

export async function getOrderForPayment(orderId: string, userId: string): Promise<OrderPaymentDetails | null> {
    if (!orderClient) {
        return null;
    }

    const response = await orderClient.get<unknown>(`/internal/service/orders/${orderId}`);
    const parsedResponse = orderResponseSchema.safeParse(response.data);
    if (!parsedResponse.success) {
        throw new AppError(502, "BAD_GATEWAY", "Order Service returned an unexpected response");
    }

    if (parsedResponse.data.data.userId.toLowerCase() !== userId) {
        throw new AppError(404, "ORDER_NOT_FOUND", "Order not found");
    }

    return {
        userId: parsedResponse.data.data.userId,
        discountAmount: parsedResponse.data.data.discountAmount ?? 0,
        items: (parsedResponse.data.data.items ?? []).map((item) => ({
            name: item.productName || item.name || "Sản phẩm",
            quantity: item.quantity,
            unitPrice: item.unitPrice,
        })),
    };
}

export async function assertOrderBelongsToUser(orderId: string, userId: string): Promise<void> {
    await getOrderForPayment(orderId, userId);
}
