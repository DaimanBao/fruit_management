import { AppError } from "@fruit-management/shared";
import { createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { sendEmailOtp } from "../clients/smtp.client";
import { sendSmsOtp } from "../clients/twilio.client";
import { env } from "../config/env";
import { logger } from "../config/logger";
import prisma from "../config/prisma";
import type { OtpChannel, OtpVerification, Prisma } from "../generated/prisma/client";
import type { OtpInput } from "../validators/auth.validator";
import type { SessionType } from "./session-policy";

const expiresIn = 300;
const resendAfter = 60;
const sendsPerHour = 5;
const maxAttempts = 5;
const pendingPrefix = "pending:";

type OtpBinding = { target: string; channel?: OtpChannel } & (
    { purpose: "REGISTER"; accountId: null; sessionType?: never } |
    { purpose: "LOGIN" | "RESET_PASSWORD" | "CHANGE_PHONE" | "CHANGE_EMAIL"; accountId: string; sessionType: SessionType }
);

export function generateOtp(): string {
    return String(randomInt(1_000_000)).padStart(6, "0");
}

function codeHash(id: string, binding: OtpBinding, code: string): string {
    return createHmac("sha256", env.OTP_HASH_SECRET)
        .update(JSON.stringify([id, binding.target, binding.purpose, binding.accountId, binding.sessionType ?? null, code]))
        .digest("hex");
}

async function lockTarget(transaction: Prisma.TransactionClient, channel: OtpChannel, target: string): Promise<void> {
    await transaction.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${channel.toLowerCase() + "-otp:" + target}, 0))`;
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

export async function issueOtp(binding: OtpBinding, requestId?: string) {
    const id = randomUUID();
    const code = generateOtp();
    const hash = codeHash(id, binding, code);
    const { accountId, target, purpose } = binding;
    const channel: OtpChannel = binding.channel ?? "SMS";

    const reservation = await prisma.$transaction(async (transaction) => {
        await lockTarget(transaction, channel, target);
        const now = new Date();
        const sends = await transaction.otpVerification.findMany({
            where: { target, channel, createdAt: { gt: new Date(now.getTime() - 3_600_000) } },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            select: { createdAt: true },
            take: sendsPerHour,
        });
        const elapsed = (index: number) => now.getTime() - sends[index].createdAt.getTime();
        if (sends.length && elapsed(0) < resendAfter * 1000) {
            throw new OtpRateLimitError("OTP_RESEND_TOO_SOON", "Wait before requesting another code",
                Math.ceil(resendAfter - elapsed(0) / 1000));
        }
        if (sends.length === sendsPerHour) {
            throw new OtpRateLimitError("OTP_RATE_LIMIT_EXCEEDED", "Too many codes requested",
                Math.ceil(3600 - elapsed(sendsPerHour - 1) / 1000));
        }
        return transaction.otpVerification.create({
            data: {
                id, accountId, target, purpose, channel, codeHash: pendingPrefix + hash,
                createdAt: now, expiresAt: new Date(now.getTime() + expiresIn * 1000),
            },
        });
    });

    try {
        await (channel === "EMAIL" ? sendEmailOtp(target, code) : sendSmsOtp(target, code));
        await prisma.$transaction(async (transaction) => {
            await lockTarget(transaction, channel, target);
            const now = new Date();
            const scope = { accountId, target, purpose, channel } as const;
            const newerIssued = await transaction.otpVerification.findFirst({
                where: { ...scope, createdAt: { gt: reservation.createdAt }, NOT: { codeHash: { startsWith: pendingPrefix } } },
                select: { id: true },
            });
            if (newerIssued || reservation.expiresAt <= now) throw otpExpired();
            await transaction.otpVerification.updateMany({
                where: {
                    ...scope, id: { not: id }, createdAt: { lte: reservation.createdAt }, usedAt: null,
                },
                data: { usedAt: now },
            });
            const activated = await transaction.otpVerification.updateMany({
                where: { id, usedAt: null, codeHash: pendingPrefix + hash },
                data: { codeHash: hash },
            });
            if (activated.count !== 1) throw otpExpired();
        });
    } catch (error) {
        logger.warn({ requestId, challengeId: id }, "OTP delivery or activation was not confirmed");
        throw error;
    }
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

function attemptsExceeded(): AppError {
    return new AppError(429, "OTP_ATTEMPTS_EXCEEDED", "Verification attempt limit exceeded");
}

// Return rejected attempts as values so the caller can commit the attempt before sending an HTTP error.
export async function consumeOtp(
    transaction: Prisma.TransactionClient, challenge: OtpVerification | null, binding: OtpBinding, input: OtpInput,
): Promise<AppError | undefined> {
    const channel: OtpChannel = binding.channel ?? "SMS";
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
