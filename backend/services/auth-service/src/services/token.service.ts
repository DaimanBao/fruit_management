import { AppError } from "@fruit-management/shared";
import { createHash, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import prisma from "../config/prisma";
import type { Account, Prisma } from "../generated/prisma/client";
import { lockAccount } from "../repositories/auth.repository";
import { findRefreshOwner, findRefreshWithAccount, insertRefresh, revokeRefresh } from "../repositories/refresh.repository";
import { accountEligible, roleAllowed, type SessionType } from "./session-policy";

export const refreshLifetimeMs = env.REFRESH_TOKEN_EXPIRES_IN_DAYS * 86_400_000;
const accessLifetimeSeconds = 900;

export function accessResponse(account: Account, sessionType: SessionType) {
    return {
        accessToken: jwt.sign({ userId: account.userId, role: account.role, sessionType }, env.JWT_ACCESS_SECRET, {
            algorithm: "HS256",
            expiresIn: env.JWT_ACCESS_EXPIRES_IN,
            issuer: env.JWT_ISSUER,
            audience: env.JWT_AUDIENCE,
            subject: account.id,
        }),
        tokenType: "Bearer",
        expiresIn: accessLifetimeSeconds,
    };
}

export function publicAccount({ id, userId, username, role }: Account) {
    return { id, userId, username, role };
}

export function refreshHash(token: string): string {
    return createHash("sha256").update(token).digest("hex");
}

export function isRefreshToken(token: string): boolean {
    return /^[A-Za-z0-9_-]{43}$/.test(token) && Buffer.from(token, "base64url").toString("base64url") === token;
}

export function invalidRefresh(): AppError {
    return new AppError(401, "INVALID_REFRESH_TOKEN", "Refresh token is invalid");
}

export async function createRefreshToken(transaction: Prisma.TransactionClient, accountId: string) {
    const token = randomBytes(32).toString("base64url");
    await insertRefresh(transaction, { accountId, tokenHash: refreshHash(token), expiresAt: new Date(Date.now() + refreshLifetimeMs) });
    return token;
}

export async function activeRefreshSession(tokenHash: string, sessionType: SessionType) {
    const current = await findRefreshWithAccount(tokenHash);
    if (!current || current.revokedAt || current.expiresAt <= new Date() ||
        !accountEligible(current.account, sessionType)) throw invalidRefresh();
    return { accountId: current.accountId, tokenHash };
}

export async function rotateRefreshToken(
    session: { accountId: string; tokenHash: string },
    sessionType: SessionType,
) {
    return prisma.$transaction(async (transaction) => {
        const account = await lockAccount(transaction, session.accountId);
        if (!account || !accountEligible(account, sessionType)) throw invalidRefresh();
        const now = new Date();
        const result = await revokeRefresh(transaction, session, now, now);
        if (result.count !== 1) throw invalidRefresh();
        const token = await createRefreshToken(transaction, account.id);
        return { token, data: accessResponse(account, sessionType) };
    });
}

export async function revokeRefreshToken(tokenHash: string, sessionType: SessionType): Promise<void> {
    const session = await findRefreshOwner(tokenHash);
    if (!session) return;
    await prisma.$transaction(async (transaction) => {
        const account = await lockAccount(transaction, session.accountId);
        if (!account || !roleAllowed(account.role, sessionType)) return;
        await revokeRefresh(transaction, { tokenHash, accountId: account.id }, new Date());
    });
}
