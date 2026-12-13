import { AppError } from "@fruit-management/shared";
import { z } from "zod";

export const numericValue = z.union([z.number(), z.string().trim().min(1)])
    .transform((value) => Number(value))
    .pipe(z.number().finite());

export function parseInternalData<T>(payload: unknown, dataSchema: z.ZodType<T>): T {
    const responseSchema = z.object({
        success: z.literal(true),
        data: dataSchema,
    }).passthrough();
    const result = responseSchema.safeParse(payload);
    if (!result.success) {
        throw new AppError(502, "BAD_GATEWAY", "Internal service returned an invalid response");
    }
    return result.data.data;
}
