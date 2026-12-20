import { AppError, createInternalClient } from "@fruit-management/shared";
import { z } from "zod";
import { env } from "../config/env";

const productBatchClient = createInternalClient({
    baseURL: env.PRODUCT_SERVICE_URL,
    internalApiKey: env.INTERNAL_API_KEY,
});

const batchProductSchema = z.object({
    id: z.uuid().transform((value) => value.toLowerCase()),
    price: z.union([z.number(), z.string()]).transform(Number).refine((value) => Number.isFinite(value) && value > 0),
    isAvailable: z.boolean(),
});

const batchResponseSchema = z.object({
    success: z.literal(true),
    data: z.array(batchProductSchema),
});

export type ProductServiceItem = z.infer<typeof batchProductSchema>;

export const productClient = {
    async getBatchProducts(ids: string[]): Promise<ProductServiceItem[]> {
        const response = await productBatchClient.post("/internal/service/products/batch", { ids });
        const result = batchResponseSchema.safeParse(response.data);
        if (!result.success) {
            throw new AppError(502, "INVALID_UPSTREAM_RESPONSE", "Product Service returned an invalid response");
        }
        return result.data.data;
    },
};
