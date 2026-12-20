import prisma from "../config/prisma";
import type { Prisma } from "../generated/prisma/client";

export const accountByUsername = (username: string) => prisma.account.findUnique({ where: { username } });
export const accountById = (id: string) => prisma.account.findUnique({ where: { id } });
export const accountByUserId = (userId: string) => prisma.account.findUnique({ where: { userId } });
export const accountWithOAuthById = (id: string) => prisma.account.findUnique({
    where: { id },
    include: { oauthAccounts: true },
});
export const createCustomerAccount = (data: Pick<Prisma.AccountCreateInput, "id" | "userId" | "username" | "passwordHash">) =>
    prisma.account.create({ data: { ...data, role: "CUSTOMER" } });
export const createGoogleCustomerAccount = (data: { id: string; userId: string; providerAccountId: string }) =>
    prisma.account.create({
        data: {
            id: data.id,
            userId: data.userId,
            username: null,
            passwordHash: null,
            role: "CUSTOMER",
            oauthAccounts: { create: { provider: "GOOGLE", providerAccountId: data.providerAccountId } },
        },
    });
export const oauthAccountByProvider = (provider: "GOOGLE", providerAccountId: string) =>
    prisma.oAuthAccount.findUnique({
        where: { provider_providerAccountId: { provider, providerAccountId } },
        include: { account: true },
    });
export const createOAuthAccount = (accountId: string, provider: "GOOGLE", providerAccountId: string) =>
    prisma.oAuthAccount.create({ data: { accountId, provider, providerAccountId } });
export const deleteOAuthAccount = (accountId: string, provider: "GOOGLE") =>
    prisma.oAuthAccount.delete({ where: { accountId_provider: { accountId, provider } } });
export const updatePasswordHash = (id: string, passwordHash: string) =>
    prisma.account.update({ where: { id }, data: { passwordHash } });

export async function lockAccount(transaction: Prisma.TransactionClient, id: string) {
    const [row] = await transaction.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "Account" WHERE "id" = ${id}::uuid FOR UPDATE`;
    return row ? transaction.account.findUnique({ where: { id } }) : null;
}
