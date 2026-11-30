import prisma from "../config/prisma";
import type { Prisma } from "../generated/prisma/client";

export const accountByUsername = (username: string) => prisma.account.findUnique({ where: { username } });
export const accountById = (id: string) => prisma.account.findUnique({ where: { id } });
export const createCustomerAccount = (data: Pick<Prisma.AccountCreateInput, "id" | "userId" | "username" | "passwordHash">) =>
    prisma.account.create({ data: { ...data, role: "CUSTOMER" } });

export async function lockAccount(transaction: Prisma.TransactionClient, id: string) {
    const [row] = await transaction.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "Account" WHERE "id" = ${id}::uuid FOR UPDATE`;
    return row ? transaction.account.findUnique({ where: { id } }) : null;
}
