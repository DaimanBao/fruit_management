import { AppError } from "@fruit-management/shared";
import { randomUUID } from "node:crypto";
import { verifyGoogleIdToken } from "../clients/google.client";
import { createUser, findUserByEmail, updateUserEmail } from "../clients/user.client";
import prisma from "../config/prisma";
import {
    accountById,
    accountByUserId,
    createGoogleCustomerAccount,
    oauthAccountByProvider,
    updatePasswordHash,
} from "../repositories/auth.repository";
import { consumeOtp, invalidOtp, issueOtp, lockOtp, otpStateError } from "./otp.service";
import { hashPassword, verifyPassword } from "./password.service";
import { requireEligibleAccount } from "./session-policy";
import { accessResponse, createRefreshToken, publicAccount } from "./token.service";

export async function googleAuth(idToken: string, requestId?: string) {
    const identity = await verifyGoogleIdToken(idToken);
    const existing = await oauthAccountByProvider("GOOGLE", identity.sub);

    if (existing) {
        requireEligibleAccount(existing.account, "CLIENT");
        const token = await prisma.$transaction((tx) => createRefreshToken(tx, existing.account.id));
        return {
            created: false,
            token,
            data: { ...accessResponse(existing.account, "CLIENT"), account: publicAccount(existing.account) },
        };
    }

    const existingUser = identity.email ? await findUserByEmail(identity.email, requestId) : null;
    if (existingUser) {
        const account = await accountByUserId(existingUser.id);
        if (account) {
            requireEligibleAccount(account, "CLIENT");
            await prisma.oAuthAccount.upsert({
                where: {
                    accountId_provider: {
                        accountId: account.id,
                        provider: "GOOGLE",
                    },
                },
                update: { providerAccountId: identity.sub },
                create: {
                    accountId: account.id,
                    provider: "GOOGLE",
                    providerAccountId: identity.sub,
                },
            });
            const token = await prisma.$transaction((tx) => createRefreshToken(tx, account.id));
            return {
                created: false,
                token,
                data: { ...accessResponse(account, "CLIENT"), account: publicAccount(account) },
            };
        }

        const newAccount = await createGoogleCustomerAccount({
            id: randomUUID(),
            userId: existingUser.id,
            providerAccountId: identity.sub,
        });
        const token = await prisma.$transaction((tx) => createRefreshToken(tx, newAccount.id));
        return {
            created: true,
            token,
            data: { ...accessResponse(newAccount, "CLIENT"), account: publicAccount(newAccount) },
        };
    }

    const userId = randomUUID();
    const accountId = randomUUID();
    await createUser(
        { id: userId, displayName: identity.name?.trim() || "Customer", email: identity.email, phone: null },
        requestId,
    );
    const account = await createGoogleCustomerAccount({ id: accountId, userId, providerAccountId: identity.sub });
    const token = await prisma.$transaction((tx) => createRefreshToken(tx, account.id));
    return {
        created: true,
        token,
        data: { ...accessResponse(account, "CLIENT"), account: publicAccount(account) },
    };
}

export async function requestForgotPasswordOtp(email: string, requestId?: string) {
    const user = await findUserByEmail(email, requestId);
    const account = user ? await accountByUserId(user.id) : null;
    if (!account) {
        throw new AppError(404, "USER_NOT_FOUND", "No account found with that email");
    }
    return issueOtp({ purpose: "RESET_PASSWORD", target: email, accountId: account.id }, requestId);
}

export async function verifyForgotPasswordOtp(challengeId: string, otp: string, newPassword: string) {
    const challenge = await prisma.otpVerification.findUnique({ where: { id: challengeId } });
    if (!challenge || challenge.purpose !== "RESET_PASSWORD" || challenge.channel !== "EMAIL" || !challenge.accountId) {
        throw invalidOtp();
    }
    const stateError = otpStateError(challenge);
    if (stateError) throw stateError;

    const newHash = await hashPassword(newPassword);
    const accountId = challenge.accountId;

    const failure = await prisma.$transaction(async (tx) => {
        const locked = await lockOtp(tx, challengeId);
        const err = await consumeOtp(tx, locked, {
            purpose: "RESET_PASSWORD", target: challenge.target, accountId,
        }, { challengeId, otp });
        if (err) return err;

        await tx.account.update({ where: { id: accountId }, data: { passwordHash: newHash } });
        await tx.refreshToken.updateMany({
            where: { accountId, revokedAt: null },
            data: { revokedAt: new Date() },
        });
    });
    if (failure) throw failure;
}

export async function changePassword(accountId: string, currentPassword: string | undefined, newPassword: string) {
    const account = await accountById(accountId);
    if (!account) throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found");

    if (account.passwordHash) {
        if (!currentPassword || !(await verifyPassword(currentPassword, account.passwordHash))) {
            throw new AppError(401, "INVALID_CREDENTIALS", "Current password is invalid");
        }
    }

    await updatePasswordHash(account.id, await hashPassword(newPassword));
}

export async function requestChangeEmailOtp(accountId: string, email: string, requestId?: string) {
    const account = await accountById(accountId);
    if (!account) throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found");

    if (await findUserByEmail(email, requestId)) {
        throw new AppError(409, "EMAIL_ALREADY_EXISTS", "Email is already in use");
    }

    return issueOtp({ purpose: "CHANGE_EMAIL", target: email, accountId: account.id }, requestId);
}

export async function verifyChangeEmailOtp(
    accountId: string, challengeId: string, otp: string, email: string, requestId?: string,
) {
    const account = await accountById(accountId);
    if (!account) throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found");

    const failure = await prisma.$transaction(async (tx) => {
        const locked = await lockOtp(tx, challengeId);
        return consumeOtp(tx, locked, {
            purpose: "CHANGE_EMAIL", target: email, accountId: account.id,
        }, { challengeId, otp });
    });
    if (failure) throw failure;

    await updateUserEmail(account.userId, email, requestId);
    return { email };
}
