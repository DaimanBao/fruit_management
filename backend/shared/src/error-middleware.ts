import type { ErrorRequestHandler, RequestHandler } from "express";
import type { Logger } from "pino";
import { ZodError } from "zod";
import { AppError } from "./app-error";
import { sendError } from "./response";

export const notFoundHandler: RequestHandler = (_request, _response, next) => {
    next(new AppError(404, "NOT_FOUND", "Route not found"));
};

export function createErrorHandler(logger: Logger): ErrorRequestHandler {
    return (error: unknown, request, response, next) => {
        if (response.headersSent) {
            logger.error({ requestId: response.locals.requestId, method: request.method }, "Request failed after response started");
            // Express closes the response. Pass a safe error because its final handler can log it.
            next(new Error("Request failed after response started"));
            return;
        }

        if (error instanceof AppError) {
            sendError(response, error.statusCode, error.errorCode, error.message);
            return;
        }

        if (error instanceof ZodError) {
            sendError(response, 400, "VALIDATION_ERROR", "Invalid request data");
            return;
        }

        if (error instanceof URIError && "status" in error && error.status === 400) {
            sendError(response, 400, "VALIDATION_ERROR", "Invalid request path");
            return;
        }

        // Match known Express JSON parser failures without using their raw body or message.
        if (typeof error === "object" && error !== null && "type" in error) {
            switch (error.type) {
                case "entity.parse.failed":
                    sendError(response, 400, "VALIDATION_ERROR", "Invalid JSON request body");
                    return;
                case "entity.too.large":
                    sendError(response, 413, "VALIDATION_ERROR", "Request body is too large");
                    return;
                case "encoding.unsupported":
                case "charset.unsupported":
                    sendError(response, 415, "VALIDATION_ERROR", "Unsupported request body encoding");
                    return;
                case "request.size.invalid":
                case "request.aborted":
                    sendError(response, 400, "VALIDATION_ERROR", "Incomplete request body");
                    return;
            }
        }

        logger.error({
            requestId: response.locals.requestId,
            method: request.method,
            statusCode: 500,
        }, "Unexpected request failure");
        sendError(response, 500, "INTERNAL_SERVER_ERROR", "An unexpected error occurred");
    };
}
