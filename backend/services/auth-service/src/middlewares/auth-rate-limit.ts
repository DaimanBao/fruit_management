import { AppError } from "@fruit-management/shared";
import type { RequestHandler } from "express";
import { ipKeyGenerator, MemoryStore, rateLimit, type Options } from "express-rate-limit";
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
const maxTrackedKeys = 10_000;

class BoundedMemoryStore extends MemoryStore {
    override async increment(key: string) {
        if (this.current.size + this.previous.size >= maxTrackedKeys &&
            !this.current.has(key) && !this.previous.has(key)) {
            return { totalHits: Number.MAX_SAFE_INTEGER, resetTime: new Date(Date.now() + this.windowMs) };
        }
        return super.increment(key);
    }

    override async decrement(key: string): Promise<void> {
        const client = this.current.get(key) ?? this.previous.get(key);
        if (client && client.totalHits > 0 && client.resetTime.getTime() > Date.now()) {
            client.totalHits--;
        }
    }
}

function tooManyRequests(): AppError {
    return new AppError(429, "RATE_LIMIT_EXCEEDED", "Too many requests");
}

function limiter(options: Partial<Options>) {
    return rateLimit({
        store: new BoundedMemoryStore(),
        standardHeaders: "draft-7",
        legacyHeaders: false,
        keyGenerator: (request) => ipKeyGenerator(request.socket.remoteAddress ?? "unknown"),
        handler: (_request, _response, next) => next(tooManyRequests()),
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

// Refund eligible requests. Unrecognized tokens never get a counter keyed by attacker input.
export const refreshAddressLimit = limiter({
    windowMs: minute,
    limit: 30,
    skipSuccessfulRequests: true,
    requestWasSuccessful: (_request, response) => response.locals.validRefreshSession === true,
});

const refreshWindows = new Map<string, { attempts: number; expiresAt: number }>();

export function countSessionRefresh(tokenHash: string): number | undefined {
    const now = Date.now();
    let current = refreshWindows.get(tokenHash);
    if (!current || current.expiresAt <= now) {
        refreshWindows.delete(tokenHash);
        if (refreshWindows.size >= maxTrackedKeys) {
            for (const [hash, window] of refreshWindows) {
                if (window.expiresAt <= now) refreshWindows.delete(hash);
            }
            if (refreshWindows.size >= maxTrackedKeys) return 60;
        }
        current = { attempts: 0, expiresAt: now + minute };
        refreshWindows.set(tokenHash, current);
    }
    if (current.attempts >= 30) return Math.ceil((current.expiresAt - now) / 1000);
    current.attempts++;
}

export function carryRefreshWindow(previous: string, replacement: string): void {
    const window = refreshWindows.get(previous);
    refreshWindows.delete(previous);
    if (window && window.expiresAt > Date.now()) refreshWindows.set(replacement, window);
}

