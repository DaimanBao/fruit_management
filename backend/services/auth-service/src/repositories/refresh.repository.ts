import prisma from "../config/prisma";
import type { Prisma } from "../generated/prisma/client";

export function findRefreshWithAccount(tokenHash: string) {
    return prisma.refreshToken.findUnique({ where: { tokenHash }, include: { account: true } });
}

export function findRefreshOwner(tokenHash: string) {
    return prisma.refreshToken.findUnique({ where: { tokenHash }, select: { accountId: true } });
}

export function insertRefresh(
    transaction: Prisma.TransactionClient, data: { accountId: string; tokenHash: string; expiresAt: Date },
) {
    return transaction.refreshToken.create({ data });
}

export function revokeRefresh(
    transaction: Prisma.TransactionClient, session: { accountId: string; tokenHash: string }, now: Date,
    expiresAfter?: Date,
) {
    return transaction.refreshToken.updateMany({
        where: { ...session, revokedAt: null, ...(expiresAfter && { expiresAt: { gt: expiresAfter } }) },
        data: { revokedAt: now },
    });
}
