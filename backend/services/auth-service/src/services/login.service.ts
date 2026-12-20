import { AppError } from "@fruit-management/shared";
import prisma from "../config/prisma";
import { accountByUsername } from "../repositories/auth.repository";
import type { Credentials } from "../validators/auth.validator";
import { verifyPassword } from "./password.service";
import { requireEligibleAccount, type SessionType } from "./session-policy";
import { accessResponse, createRefreshToken, publicAccount } from "./token.service";

export async function login(input: Credentials, sessionType: SessionType) {
    const account = await accountByUsername(input.username);
    const matches = await verifyPassword(input.password, account?.passwordHash ?? undefined);
    if (!account || !matches) {
        throw new AppError(401, "INVALID_CREDENTIALS", "Username or password is invalid");
    }
    requireEligibleAccount(account, sessionType);

    const token = await prisma.$transaction((transaction) => createRefreshToken(transaction, account.id));
    return { token, data: { ...accessResponse(account, sessionType), account: publicAccount(account) } };
}
