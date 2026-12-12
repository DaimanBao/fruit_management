import { AppError, createInternalClient, REQUEST_ID_HEADER } from "@fruit-management/shared";
import { z } from "zod";
import { env } from "../config/env";

const client = createInternalClient({
    baseURL: env.AUTH_SERVICE_URL,
    internalApiKey: env.INTERNAL_API_KEY,
    timeout: env.INTERNAL_HTTP_TIMEOUT_MS,
});

const customerIdsResponse = z.object({
    success: z.literal(true),
    data: z.array(z.uuid()),
});

export async function getCustomerUserIds(requestId?: string): Promise<string[]> {
    const response = await client.get<unknown>("/internal/service/accounts/customers", {
        headers: { [REQUEST_ID_HEADER]: requestId },
    });
    const parsed = customerIdsResponse.safeParse(response.data);
    if (!parsed.success) {
        throw new AppError(502, "BAD_GATEWAY", "Auth Service returned an invalid customer list");
    }
    return parsed.data.data;
}