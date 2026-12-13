import { createInternalClient } from "@fruit-management/shared";
import { z } from "zod";
import { env } from "../config/env";
import type { PromotionCalculationInput } from "../services/order.types";
import { numericValue, parseInternalData } from "./internal-response";

const promotionClient = createInternalClient({
    baseURL: env.PROMOTION_SERVICE_URL,
    internalApiKey: env.INTERNAL_API_KEY,
    timeout: env.INTERNAL_HTTP_TIMEOUT_MS,
});

const calculationSchema = z.object({
    itemDiscounts: z.array(z.object({
        supplierProductId: z.uuid(),
        discountAmount: numericValue,
    })),
    productDiscountAmount: numericValue,
    voucher: z.object({
        voucherId: z.uuid(),
        voucherCode: z.string(),
        voucherDiscountAmount: numericValue,
    }).nullable(),
    voucherDiscountAmount: numericValue,
    finalMerchandiseAmount: numericValue,
});

const voucherReservationSchema = z.object({
    id: z.uuid(),
    voucherId: z.uuid(),
    userId: z.uuid(),
    orderId: z.uuid(),
    discountAmount: numericValue,
    status: z.literal("ACTIVE"),
});
const voucherReleaseSchema = z.object({
    releasedCount: z.number().int().nonnegative(),
});

export type PromotionCalculation = z.infer<typeof calculationSchema>;

export const promotionClientApi = {
    async calculate(input: PromotionCalculationInput, requestId: string): Promise<PromotionCalculation> {
        const response = await promotionClient.post(
            "/internal/service/promotions/calculate",
            input,
            { headers: { "x-request-id": requestId } },
        );
        return parseInternalData(response.data, calculationSchema);
    },

    async reserveVoucher(
        input: { voucherId: string; userId: string; orderId: string; discountAmount: number },
        requestId: string,
    ): Promise<void> {
        const response = await promotionClient.post(
            "/internal/service/promotions/vouchers/reserve",
            input,
            { headers: { "x-request-id": requestId } },
        );
        parseInternalData(response.data, voucherReservationSchema);
    },

    async releaseVoucher(orderId: string, voucherId: string | undefined, requestId: string): Promise<void> {
        const response = await promotionClient.post(
            "/internal/service/promotions/vouchers/release",
            { orderId, ...(voucherId ? { voucherId } : {}) },
            { headers: { "x-request-id": requestId } },
        );
        parseInternalData(response.data, voucherReleaseSchema);
    },
};
