import { createInternalClient } from "@fruit-management/shared";
import { z } from "zod";
import { env } from "../config/env";
import { parseInternalData } from "./internal-response";

const userClient = createInternalClient({
    baseURL: env.USER_SERVICE_URL,
    internalApiKey: env.INTERNAL_API_KEY,
    timeout: env.INTERNAL_HTTP_TIMEOUT_MS,
});

const userSchema = z.object({
    id: z.uuid(),
    displayName: z.string(),
    phone: z.string().nullable(),
    address: z.string().nullable(),
});

export type UserProfile = z.infer<typeof userSchema>;

export const userClientApi = {
    async getById(userId: string, requestId: string): Promise<UserProfile> {
        const response = await userClient.get(`/internal/service/users/${userId}`, {
            headers: { "x-request-id": requestId },
        });
        return parseInternalData(response.data, userSchema);
    },
};
