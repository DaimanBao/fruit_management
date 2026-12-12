import { AppError } from "@fruit-management/shared";
import { randomUUID } from "node:crypto";
import { verifyGoogleIdToken } from "../clients/google.client";
import {
    createUser,
    findUser,
    findUserByEmail,
    removeUserEmail,
    updateUserEmail,
    updateUserPhone,
} from "../clients/user.client";
import prisma from "../config/prisma";
import {
    accountById,
    accountByUsername,
    accountByUserId,
    accountWithOAuthById,
    createGoogleCustomerAccount,
    createOAuthAccount,
    deleteOAuthAccount,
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

export async function linkGoogle(accountId: string, idToken: string) {
    const account = await accountWithOAuthById(accountId);
    if (!account) throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found");
    requireEligibleAccount(account, "CLIENT");
    if (account.oauthAccounts.some((o) => o.provider === "GOOGLE")) {
        throw new AppError(409, "GOOGLE_ALREADY_LINKED", "Google account is already linked");
    }

    const identity = await verifyGoogleIdToken(idToken);
    const existing = await oauthAccountByProvider("GOOGLE", identity.sub);
    if (existing) {
        throw new AppError(409, "GOOGLE_ACCOUNT_IN_USE", "Google account is already linked to another user");
    }

    await createOAuthAccount(account.id, "GOOGLE", identity.sub);
}

export async function unlinkGoogle(accountId: string, requestId?: string) {
    const account = await accountWithOAuthById(accountId);
    if (!account) throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found");
    requireEligibleAccount(account, "CLIENT");
    if (!account.oauthAccounts.some((o) => o.provider === "GOOGLE")) {
        throw new AppError(404, "GOOGLE_NOT_LINKED", "Google account is not linked");
    }

    const user = await findUser(account.userId, requestId);
    const hasPasswordLogin = Boolean(account.username && account.passwordHash);
    const hasPhoneRecovery = Boolean(user?.phone);
    if (!hasPasswordLogin && !hasPhoneRecovery) {
        throw new AppError(400, "LAST_LOGIN_METHOD", "Cannot unlink Google without another login method");
    }

    await deleteOAuthAccount(account.id, "GOOGLE");
}

export async function requestForgotPasswordOtp(identifier: string, channel: "SMS" | "EMAIL", requestId?: string) {
    let account = null;
    let user = null;

    if (channel === "EMAIL" && identifier.includes("@")) {
        user = await findUserByEmail(identifier.toLowerCase(), requestId);
        if (user) account = await accountByUserId(user.id);
    } else {
        account = await accountByUsername(identifier.toLowerCase());
        if (account) user = await findUser(account.userId, requestId);
    }

    if (!account || !user) {
        throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found");
    }
    requireEligibleAccount(account, "CLIENT");

    const target = channel === "SMS" ? user.phone : user.email;
    if (!target) {
        throw new AppError(
            400,
            channel === "SMS" ? "PHONE_NOT_LINKED" : "EMAIL_NOT_LINKED",
            `Account has no ${channel === "SMS" ? "phone number" : "email"} for OTP`,
        );
    }

    return issueOtp({ purpose: "RESET_PASSWORD", channel, accountId: account.id, target, sessionType: "CLIENT" }, requestId);
}

export async function verifyForgotPasswordOtp(challengeId: string, otp: string, newPassword: string) {
    const challenge = await prisma.otpVerification.findUnique({ where: { id: challengeId } });
    if (!challenge || challenge.purpose !== "RESET_PASSWORD" || !challenge.accountId) {
        throw invalidOtp();
    }
    const stateError = otpStateError(challenge);
    if (stateError) throw stateError;

    const passwordHash = await hashPassword(newPassword);
    await prisma.$transaction(async (tx) => {
        const locked = await lockOtp(tx, challenge.id);
        if (!locked) throw invalidOtp();
        const account = await accountById(locked.accountId!);
        if (!account) throw invalidOtp();
        requireEligibleAccount(account, "CLIENT");
        const failure = await consumeOtp(tx, locked, {
            purpose: "RESET_PASSWORD", accountId: account.id, target: locked.target, sessionType: "CLIENT",
        }, { challengeId, otp });
        if (failure) throw failure;
        await tx.account.update({ where: { id: account.id }, data: { passwordHash } });
        await tx.refreshToken.updateMany({ where: { accountId: account.id, revokedAt: null }, data: { revokedAt: new Date() } });
    });
}

export async function resetPasswordWithGoogle(idToken: string, newPassword: string) {
    const identity = await verifyGoogleIdToken(idToken);
    const oauth = await oauthAccountByProvider("GOOGLE", identity.sub);
    if (!oauth) {
        throw new AppError(404, "ACCOUNT_NOT_FOUND", "No account linked to this Google identity");
    }
    requireEligibleAccount(oauth.account, "CLIENT");

    const passwordHash = await hashPassword(newPassword);
    await prisma.$transaction(async (tx) => {
        await tx.account.update({ where: { id: oauth.account.id }, data: { passwordHash } });
        await tx.refreshToken.updateMany({ where: { accountId: oauth.account.id, revokedAt: null }, data: { revokedAt: new Date() } });
    });
}

export async function changePassword(accountId: string, currentPassword: string | undefined, newPassword: string) {
    const account = await accountById(accountId);
    if (!account) throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found");
    requireEligibleAccount(account, "CLIENT");

    if (account.passwordHash) {
        if (!currentPassword) {
            throw new AppError(400, "CURRENT_PASSWORD_REQUIRED", "Current password is required");
        }
        const matches = await verifyPassword(currentPassword, account.passwordHash);
        if (!matches) {
            throw new AppError(401, "INVALID_CREDENTIALS", "Current password is invalid");
        }
    }

    const passwordHash = await hashPassword(newPassword);
    await updatePasswordHash(account.id, passwordHash);
}

export async function requestChangePhoneOtp(accountId: string, phone: string, requestId?: string) {
    const account = await accountById(accountId);
    if (!account) throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found");
    requireEligibleAccount(account, "CLIENT");
    return issueOtp({ purpose: "CHANGE_PHONE", channel: "SMS", accountId: account.id, target: phone, sessionType: "CLIENT" }, requestId);
}

export async function verifyChangePhoneOtp(
    accountId: string,
    challengeId: string,
    otp: string,
    phone: string,
    requestId?: string,
) {
    const challenge = await prisma.otpVerification.findUnique({ where: { id: challengeId } });
    if (
        !challenge ||
        challenge.purpose !== "CHANGE_PHONE" ||
        challenge.channel !== "SMS" ||
        challenge.accountId !== accountId ||
        challenge.target !== phone
    ) {
        throw invalidOtp();
    }
    const stateError = otpStateError(challenge);
    if (stateError) throw stateError;

    const account = await accountById(accountId);
    if (!account) throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found");
    requireEligibleAccount(account, "CLIENT");

    await prisma.$transaction(async (tx) => {
        const locked = await lockOtp(tx, challenge.id);
        if (!locked) throw invalidOtp();
        const failure = await consumeOtp(tx, locked, {
            purpose: "RESET_PASSWORD", accountId: account.id, target: locked.target, sessionType: "CLIENT",
        }, { challengeId, otp });
        if (failure) throw failure;
    });

    return updateUserPhone(account.userId, phone, requestId);
}

export async function requestChangeEmailOtp(accountId: string, email: string, requestId?: string) {
    const account = await accountById(accountId);
    if (!account) throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found");
    requireEligibleAccount(account, "CLIENT");
    return issueOtp({ purpose: "CHANGE_EMAIL", channel: "EMAIL", accountId: account.id, target: email, sessionType: "CLIENT" }, requestId);
}

export async function verifyChangeEmailOtp(
    accountId: string,
    challengeId: string,
    otp: string,
    email: string,
    requestId?: string,
) {
    const challenge = await prisma.otpVerification.findUnique({ where: { id: challengeId } });
    if (
        !challenge ||
        challenge.purpose !== "CHANGE_EMAIL" ||
        challenge.channel !== "EMAIL" ||
        challenge.accountId !== accountId ||
        challenge.target !== email
    ) {
        throw invalidOtp();
    }
    const stateError = otpStateError(challenge);
    if (stateError) throw stateError;

    const account = await accountById(accountId);
    if (!account) throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found");
    requireEligibleAccount(account, "CLIENT");

    await prisma.$transaction(async (tx) => {
        const locked = await lockOtp(tx, challenge.id);
        if (!locked) throw invalidOtp();
        const failure = await consumeOtp(tx, locked, {
            purpose: "RESET_PASSWORD", accountId: account.id, target: locked.target, sessionType: "CLIENT",
        }, { challengeId, otp });
        if (failure) throw failure;
    });

    return updateUserEmail(account.userId, email, requestId);
}

export async function unlinkEmail(accountId: string, requestId?: string) {
    const account = await accountWithOAuthById(accountId);
    if (!account) throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found");
    requireEligibleAccount(account, "CLIENT");

    const user = await findUser(account.userId, requestId);
    if (!user) throw new AppError(502, "BAD_GATEWAY", "Account profile is unavailable");
    if (!user.email) throw new AppError(404, "EMAIL_NOT_LINKED", "Email is not linked");

    const hasPhoneRecovery = Boolean(user.phone);
    const hasGoogleRecovery = account.oauthAccounts.some((o) => o.provider === "GOOGLE");
    if (!hasPhoneRecovery && !hasGoogleRecovery) {
        throw new AppError(400, "LAST_RECOVERY_METHOD", "Cannot unlink email because it is the last recovery method");
    }

    return removeUserEmail(account.userId, requestId);
}
