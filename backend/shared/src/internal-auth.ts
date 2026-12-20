import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";
import { AppError } from "./app-error";
import { internalApiKeySchema } from "./environment";
import { isRequestId, REQUEST_ID_HEADER, setRequestId } from "./request-id";

export const INTERNAL_API_KEY_HEADER = "x-internal-api-key";
export const internalAuthentication = Symbol("internalAuthentication");

declare global {
    namespace Express {
        interface Locals {
            [internalAuthentication]?: true;
        }
    }
}

export function requireInternalApiKey(internalApiKey: string): RequestHandler {
    if (!internalApiKeySchema.safeParse(internalApiKey).success) {
        throw new Error("Invalid internal API key configuration");
    }

    const expectedDigest = createHash("sha256").update(internalApiKey).digest();
    return (request, response, next) => {
        const values = request.headersDistinct[INTERNAL_API_KEY_HEADER];
        if (values?.length !== 1 || !internalApiKeySchema.safeParse(values[0]).success ||
            !timingSafeEqual(expectedDigest, createHash("sha256").update(values[0]).digest())) {
            next(new AppError(401, "INVALID_INTERNAL_API_KEY", "Internal authentication failed"));
            return;
        }

        response.locals[internalAuthentication] = true;
        const ids = request.headersDistinct[REQUEST_ID_HEADER];
        if (ids?.length === 1 && isRequestId(ids[0])) {
            setRequestId(response, ids[0]);
        } else if (!response.locals.requestId) {
            setRequestId(response, randomUUID());
        }
        next();
    };
}
