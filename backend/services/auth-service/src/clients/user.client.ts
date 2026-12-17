import { AppError, createInternalClient, phoneSchema, REQUEST_ID_HEADER } from "@fruit-management/shared";
import { z } from "zod";
import { env } from "../config/env";

const client = createInternalClient({
    baseURL: env.USER_SERVICE_URL,
    internalApiKey: env.INTERNAL_API_KEY,
    timeout: env.INTERNAL_HTTP_TIMEOUT_MS,
});
const userDataSchema = z.object({
    id: z.uuid(), displayName: z.string(), phone: phoneSchema.nullable(),
    email: z.string().nullable(), address: z.string().nullable(), image: z.string().nullable(),
});
const userResponse = z.object({
    success: z.literal(true),
    data: userDataSchema,
});
const userBatchResponse = z.object({
    success: z.literal(true),
    data: z.array(userDataSchema),
});
const usersPath = "/internal/service/users";

function parseUser(data: unknown, id: string) {
    const parsed = userResponse.safeParse(data);
    if (!parsed.success || parsed.data.data.id !== id) {
        throw new AppError(502, "BAD_GATEWAY", "User Service returned an invalid profile");
    }
    return parsed.data.data;
}

function requestOptions(requestId?: string) {
    return { headers: { [REQUEST_ID_HEADER]: requestId }, maxContentLength: 8192 };
}

export async function findUser(id: string, requestId?: string) {
    try {
        const response = await client.get<unknown>(usersPath + "/" + id, requestOptions(requestId));
        return parseUser(response.data, id);
    } catch (error) {
        if (error instanceof AppError && error.statusCode === 404 && error.errorCode === "UPSTREAM_HTTP_ERROR") {
            return null;
        }
        throw error;
    }
}

export async function createUser(
    user: { id: string; displayName: string; phone?: string | null; email?: string | null },
    requestId?: string,
) {
    const response = await client.post<unknown>(usersPath, user, requestOptions(requestId));
    return parseUser(response.data, user.id);
}

export async function findUserByEmail(email: string, requestId?: string) {
    try {
        const response = await client.get<unknown>(usersPath + "/by-email", {
            ...requestOptions(requestId),
            params: { email },
        });
        const parsed = userResponse.safeParse(response.data);
        if (!parsed.success) {
            throw new AppError(502, "BAD_GATEWAY", "User Service returned an invalid profile");
        }
        return parsed.data.data;
    } catch (error) {
        if (error instanceof AppError && error.statusCode === 404 && error.errorCode === "UPSTREAM_HTTP_ERROR") {
            return null;
        }
        throw error;
    }
}

export async function updateUserPhone(id: string, phone: string, requestId?: string) {
    const response = await client.patch<unknown>(`${usersPath}/${id}/phone`, { phone }, requestOptions(requestId));
    return parseUser(response.data, id);
}

export async function updateUserEmail(id: string, email: string, requestId?: string) {
    const response = await client.patch<unknown>(`${usersPath}/${id}/email`, { email }, requestOptions(requestId));
    return parseUser(response.data, id);
}

export async function removeUserEmail(id: string, requestId?: string) {
    const response = await client.delete<unknown>(`${usersPath}/${id}/email`, requestOptions(requestId));
    return parseUser(response.data, id);
}

export async function findUsersBatch(ids: string[], requestId?: string) {
    if (ids.length === 0) return [];
    const response = await client.post<unknown>(
        `${usersPath}/batch`,
        { ids },
        { headers: { [REQUEST_ID_HEADER]: requestId }, maxContentLength: 262_144 },
    );
    const parsed = userBatchResponse.safeParse(response.data);
    if (!parsed.success) {
        throw new AppError(502, "BAD_GATEWAY", "User Service returned invalid batch profiles");
    }
    return parsed.data.data;
}

export async function updateUserProfile(
    id: string,
    profile: { displayName?: string; phone?: string | null; email?: string | null; address?: string | null },
    requestId?: string,
) {
    const response = await client.patch<unknown>(`${usersPath}/${id}`, profile, requestOptions(requestId));
    return parseUser(response.data, id);
}
