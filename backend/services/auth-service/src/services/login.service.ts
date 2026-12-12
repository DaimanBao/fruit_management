import { AppError } from "@fruit-management/shared";
import { findUser } from "../clients/user.client";
import prisma from "../config/prisma";
import { accountById, accountByUsername, lockAccount } from "../repositories/auth.repository";
import type { Credentials, OtpInput } from "../validators/auth.validator";
import { consumeOtp, invalidOtp, issueOtp, lockOtp, otpStateError } from "./otp.service";
import { verifyPassword } from "./password.service";
import { requireEligibleAccount, type SessionType } from "./session-policy";
import { accessResponse, createRefreshToken, publicAccount } from "./token.service";

export async function login(input: Credentials, sessionType: SessionType, requestId?: string) {
    const account = await accountByUsername(input.username);
    const matches = await verifyPassword(input.password, account?.passwordHash ?? undefined);
    if (!account || !matches) {
        throw new AppError(401, "INVALID_CREDENTIALS", "Username or password is invalid");
    }
    requireEligibleAccount(account, sessionType);
    if (sessionType === "MANAGEMENT") {
        const token = await prisma.$transaction((transaction) => createRefreshToken(transaction, account.id));
        return { token, data: { ...accessResponse(account, sessionType), account: publicAccount(account) } };
    }
    const user = await findUser(account.userId, requestId);
    if (!user) throw new AppError(502, "BAD_GATEWAY", "Account profile is unavailable");
    if (!user.phone) throw new AppError(400, "PHONE_NOT_LINKED", "Account has no phone number for SMS OTP");
    return issueOtp({ purpose: "LOGIN", accountId: account.id, target: user.phone, sessionType }, requestId);
}

export async function completeLogin(input: OtpInput, sessionType: SessionType, requestId?: string) {
    const challenge = await prisma.otpVerification.findUnique({ where: { id: input.challengeId } });
    if (!challenge || challenge.purpose !== "LOGIN" || challenge.channel !== "SMS" || !challenge.accountId) {
        throw invalidOtp();
    }
    const stateError = otpStateError(challenge);
    if (stateError) throw stateError;
    const snapshot = await accountById(challenge.accountId);
    if (!snapshot) throw invalidOtp();
    requireEligibleAccount(snapshot, sessionType);
    const profile = await findUser(snapshot.userId, requestId);
    if (!profile || !profile.phone || profile.phone !== challenge.target) throw invalidOtp();
    const phone = profile.phone;

    const result = await prisma.$transaction(async (transaction) => {
        const account = await lockAccount(transaction, snapshot.id);
        if (!account || account.userId !== snapshot.userId) throw invalidOtp();
        requireEligibleAccount(account, sessionType);
        const locked = await lockOtp(transaction, input.challengeId);
        const failure = await consumeOtp(transaction, locked, {
            accountId: account.id, purpose: "LOGIN", target: phone, sessionType,
        }, input);
        if (failure) return failure;

        const token = await createRefreshToken(transaction, account.id);
        return { token, data: { ...accessResponse(account, sessionType), account: publicAccount(account) } };
    });
    if (result instanceof AppError) throw result;
    return result;
}
