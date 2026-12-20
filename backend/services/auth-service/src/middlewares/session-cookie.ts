import { AppError } from "@fruit-management/shared";
import type { CookieOptions, Request, RequestHandler, Response } from "express";
import { env } from "../config/env";
import { sessions, type SessionType } from "../services/session-policy";
import { isRefreshToken, refreshLifetimeMs } from "../services/token.service";

export const requireCookieOrigin: RequestHandler = (request, _response, next) => {
    if (env.NODE_ENV !== "production" || !env.CORS_ORIGIN?.length) {
        next();
        return;
    }
    const origins = request.headersDistinct.origin;
    if (origins?.length !== 1 || !env.CORS_ORIGIN.includes(origins[0])) {
        next(new AppError(403, "FORBIDDEN", "Request origin is not permitted"));
        return;
    }
    next();
};

export function readRefreshCookie(request: Request, sessionType: SessionType): string | undefined {
    const name = sessions[sessionType].cookie;
    const matches = (request.headersDistinct.cookie ?? []).flatMap((header) => header.split(";"))
        .map((cookie) => cookie.trim()).filter((cookie) => cookie.split("=", 1)[0].trim() === name);
    const token: unknown = request.cookies?.[name];
    if (matches.length === 1 && typeof token === "string" && matches[0] === name + "=" + token && isRefreshToken(token)) {
        return token;
    }
}

function cookieOptions(sessionType: SessionType): CookieOptions {
    return { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax", path: sessions[sessionType].path };
}

export function setRefreshCookie(response: Response, sessionType: SessionType, token: string): void {
    response.cookie(sessions[sessionType].cookie, token, { ...cookieOptions(sessionType), maxAge: refreshLifetimeMs });
}

export function clearRefreshCookie(response: Response, sessionType: SessionType): void {
    response.clearCookie(sessions[sessionType].cookie, cookieOptions(sessionType));
}
