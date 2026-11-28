import { randomUUID } from "node:crypto";
import type { RequestHandler, Response } from "express";
import type { Logger } from "pino";

declare global {
    namespace Express {
        interface Locals {
            requestId?: string;
        }
    }
}

export const REQUEST_ID_HEADER = "x-request-id";
const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isRequestId(value: unknown): value is string {
    return typeof value === "string" && uuidV4.test(value);
}

export function setRequestId(response: Response, requestId: string): void {
    response.locals.requestId = requestId;
    response.setHeader(REQUEST_ID_HEADER, requestId);
}

export function createRequestIdMiddleware(logger: Logger): RequestHandler {
    return (request, response, next) => {
        setRequestId(response, randomUUID());
        response.once("finish", () => {
            logger.debug({
                requestId: response.locals.requestId,
                method: request.method,
                statusCode: response.statusCode,
            }, "Request completed");
        });
        next();
    };
}
