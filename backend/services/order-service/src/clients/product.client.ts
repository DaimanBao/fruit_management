import { AppError, createInternalClient } from "@fruit-management/shared";
import { z } from "zod";
import { env } from "../config/env";
import type { StockQuantity } from "../services/order.types";
import { numericValue, parseInternalData } from "./internal-response";

const productClient = createInternalClient({
    baseURL: env.PRODUCT_SERVICE_URL,
    internalApiKey: env.INTERNAL_API_KEY,
    timeout: env.INTERNAL_HTTP_TIMEOUT_MS,
});

const productSnapshotSchema = z.object({
    id: z.uuid(),
    productId: z.uuid(),
    supplierId: z.uuid(),
    sku: z.string(),
    costPrice: numericValue,
    price: numericValue,
    product: z.object({
        name: z.string(),
        unit: z.object({
            name: z.string(),
            allowDecimal: z.boolean(),
        }),
    }),
    supplier: z.object({ name: z.string() }),
    images: z.array(z.object({ imageUrl: z.string() })),
    inventory: z.object({ stock: numericValue }).nullable(),
    isAvailable: z.boolean(),
});

const productSnapshotsSchema = z.array(productSnapshotSchema);
const emptyResponseSchema = z.null();

export type ProductSnapshot = z.infer<typeof productSnapshotSchema>;

export const productClientApi = {
    async getBatch(ids: string[], requestId: string): Promise<ProductSnapshot[]> {
        const response = await productClient.post(
            "/internal/service/products/batch",
            { ids },
            { headers: { "x-request-id": requestId } },
        );
        return parseInternalData(response.data, productSnapshotsSchema);
    },

    async deductStock(items: StockQuantity[], requestId: string): Promise<void> {
        try {
            const response = await productClient.post(
                "/internal/service/products/stock/deduct",
                { items },
                { headers: { "x-request-id": requestId } },
            );
            parseInternalData(response.data, emptyResponseSchema);
        } catch (error) {
            if (error instanceof AppError && error.statusCode === 409) {
                throw new AppError(409, "INSUFFICIENT_STOCK", "Requested quantity exceeds available stock");
            }
            throw error;
        }
    },

    async restoreStock(items: StockQuantity[], requestId: string): Promise<void> {
        const response = await productClient.post(
            "/internal/service/products/stock/restore",
            { items },
            { headers: { "x-request-id": requestId } },
        );
        parseInternalData(response.data, emptyResponseSchema);
    },
};
