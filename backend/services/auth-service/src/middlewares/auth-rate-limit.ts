import { AppError } from "@fruit-management/shared";
import type { RequestHandler } from "express";
import { ipKeyGenerator, rateLimit, type Options } from "express-rate-limit";
import { credentialsBody, type Credentials } from "../validators/auth.validator";

declare global {
    namespace Express {
        interface Locals {
            authCredentials?: Credentials;
            passwordFailed?: boolean;
            validRefreshSession?: boolean;
        }
    }
}

const minute = 60_000;

function limiter(options: Partial<Options>) {
    return rateLimit({
        standardHeaders: "draft-7",
        legacyHeaders: false,
        keyGenerator: (request) => ipKeyGenerator(request.socket.remoteAddress ?? "unknown"),
        handler: (_request, _response, next) =>
            next(new AppError(429, "RATE_LIMIT_EXCEEDED", "Too many requests")),
        ...options,
    });
}

export const parseCredentials: RequestHandler = (request, response, next) => {
    response.locals.authCredentials = credentialsBody.parse(request.body);
    next();
};

export const registrationLimit = limiter({ windowMs: 15 * minute, limit: 5 });

export const passwordLimit = limiter({
    windowMs: 15 * minute,
    limit: 5,
    keyGenerator: (_request, response) => response.locals.authCredentials?.username ?? "invalid",
    skipSuccessfulRequests: true,
    requestWasSuccessful: (_request, response) => response.locals.passwordFailed !== true,
});

export const refreshAddressLimit = limiter({
    windowMs: minute,
    limit: 30,
    skipSuccessfulRequests: true,
    requestWasSuccessful: (_request, response) => response.locals.validRefreshSession === true,
});
