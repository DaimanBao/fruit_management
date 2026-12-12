import { AppError } from "@fruit-management/shared";
import { createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { sendEmailOtp } from "../clients/smtp.client";
import { env } from "../config/env";
import { logger } from "../config/logger";
import prisma from "../config/prisma";
import type { OtpVerification, Prisma } from "../generated/prisma/client";
import type { OtpInput } from "../validators/auth.validator";

const expiresIn = 300;
const resendAfter = 60;
const sendsPerHour = 5;
const maxAttempts = 5;
const channel = "EMAIL" as const;

type OtpBinding = { target: string } & (
    { purpose: "REGISTER"; accountId: null } |
    { purpose: "RESET_PASSWORD" | "CHANGE_EMAIL"; accountId: string }
);

export function generateOtp(): string {
    return String(randomInt(1_000_000)).padStart(6, "0");
}

function codeHash(id: string, binding: OtpBinding, code: string): string {
    return createHmac("sha256", env.OTP_HASH_SECRET)
        .update(JSON.stringify([id, binding.target, binding.purpose, binding.accountId, code]))
        .digest("hex");
}

export class OtpRateLimitError extends AppError {
    constructor(errorCode: string, message: string, public readonly retryAfter: number) {
        super(429, errorCode, message);
    }
}

export function invalidOtp(): AppError {
    return new AppError(400, "INVALID_OTP", "Verification code is invalid");
}

function otpExpired(): AppError {
    return new AppError(400, "OTP_EXPIRED", "Verification code has expired");
}

function attemptsExceeded(): AppError {
    return new AppError(429, "OTP_ATTEMPTS_EXCEEDED", "Verification attempt limit exceeded");
}

export async function issueOtp(binding: OtpBinding, requestId?: string) {
    const now = new Date();
    const recentSends = await prisma.otpVerification.findMany({
        where: { target: binding.target, channel, createdAt: { gt: new Date(now.getTime() - 3_600_000) } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { createdAt: true },
        take: sendsPerHour,
    });

    if (recentSends.length > 0) {
        const elapsedSeconds = (now.getTime() - recentSends[0].createdAt.getTime()) / 1000;
        if (elapsedSeconds < resendAfter) {
            throw new OtpRateLimitError("OTP_RESEND_TOO_SOON", "Wait before requesting another code",
                Math.ceil(resendAfter - elapsedSeconds));
        }
    }
    if (recentSends.length === sendsPerHour) {
        const oldestElapsedSeconds = (now.getTime() - recentSends[sendsPerHour - 1].createdAt.getTime()) / 1000;
        throw new OtpRateLimitError("OTP_RATE_LIMIT_EXCEEDED", "Too many codes requested",
            Math.ceil(3600 - oldestElapsedSeconds));
    }

    const id = randomUUID();
    const code = generateOtp();
    const hash = codeHash(id, binding, code);

    try {
        await sendEmailOtp(binding.target, code);
    } catch (error) {
        logger.warn({ requestId, challengeId: id }, "OTP email delivery failed");
        throw error;
    }

    const issuedAt = new Date();
    const scope = { accountId: binding.accountId, target: binding.target, purpose: binding.purpose, channel };

    await prisma.$transaction(async (transaction) => {
        await transaction.otpVerification.updateMany({
            where: { ...scope, usedAt: null },
            data: { usedAt: issuedAt },
        });
        await transaction.otpVerification.create({
            data: {
                id,
                accountId: binding.accountId,
                target: binding.target,
                purpose: binding.purpose,
                channel,
                codeHash: hash,
                createdAt: issuedAt,
                expiresAt: new Date(issuedAt.getTime() + expiresIn * 1000),
            },
        });
    });

    return { challengeId: id, expiresIn, resendAfter };
}

export async function lockOtp(transaction: Prisma.TransactionClient, id: string): Promise<OtpVerification | null> {
    const [row] = await transaction.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "OtpVerification" WHERE "id" = ${id}::uuid FOR UPDATE`;
    return row ? transaction.otpVerification.findUnique({ where: { id } }) : null;
}

export function otpStateError(challenge: OtpVerification): AppError | undefined {
    if (challenge.usedAt || !/^[0-9a-f]{64}$/.test(challenge.codeHash)) return invalidOtp();
    if (challenge.expiresAt <= new Date()) return otpExpired();
    if (challenge.attempts >= maxAttempts) return attemptsExceeded();
}

// Return rejected attempts as values so the caller can commit the attempt before sending an HTTP error.
export async function consumeOtp(
    transaction: Prisma.TransactionClient, challenge: OtpVerification | null, binding: OtpBinding, input: OtpInput,
): Promise<AppError | undefined> {
    if (!challenge || challenge.channel !== channel || challenge.purpose !== binding.purpose ||
        challenge.accountId !== binding.accountId || challenge.target !== binding.target) {
        return invalidOtp();
    }
    const stateError = otpStateError(challenge);
    if (stateError) return stateError;

    const expected = Buffer.from(challenge.codeHash, "hex");
    const supplied = Buffer.from(codeHash(challenge.id, binding, input.otp), "hex");
    if (!timingSafeEqual(expected, supplied)) {
        await transaction.otpVerification.update({
            where: { id: challenge.id }, data: { attempts: { increment: 1 } },
        });
        return challenge.attempts + 1 >= maxAttempts ? attemptsExceeded() : invalidOtp();
    }

    await transaction.otpVerification.update({ where: { id: challenge.id }, data: { usedAt: new Date() } });
}
