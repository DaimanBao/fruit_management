import { AppError } from "@fruit-management/shared";
import { randomUUID } from "node:crypto";
import { createUser, findUser } from "../clients/user.client";
import { logger } from "../config/logger";
import prisma from "../config/prisma";
import { Prisma } from "../generated/prisma/client";
import { accountById, accountByUsername, createCustomerAccount } from "../repositories/auth.repository";
import type { Registration } from "../validators/auth.validator";
import { consumeOtp, issueOtp, lockOtp } from "./otp.service";
import { hashPassword } from "./password.service";

function duplicateUsername(): AppError {
    return new AppError(409, "USERNAME_ALREADY_EXISTS", "Username is already in use");
}

async function ensureUsernameAvailable(username: string): Promise<void> {
    if (await accountByUsername(username)) throw duplicateUsername();
}

export async function requestRegistrationOtp(username: string, phone: string, requestId?: string) {
    await ensureUsernameAvailable(username);
    return issueOtp({ purpose: "REGISTER", target: phone, accountId: null }, requestId);
}

export async function register(input: Registration, requestId?: string) {
    const { username, phone, displayName } = input;
    await ensureUsernameAvailable(username);
    const failure = await prisma.$transaction(async (transaction) => {
        const challenge = await lockOtp(transaction, input.challengeId);
        return consumeOtp(transaction, challenge, { purpose: "REGISTER", target: phone, accountId: null }, input);
    });
    if (failure) throw failure;

    const passwordHash = await hashPassword(input.password);
    await ensureUsernameAvailable(username);
    const accountId = randomUUID();
    const userId = randomUUID();
    const operation = { requestId, accountId, userId };

    try {
        await createUser({ id: userId, displayName, phone }, requestId);
    } catch (error) {
        if (!(error instanceof AppError) || error.errorCode === "UPSTREAM_HTTP_ERROR") throw error;
        // A timeout, disconnected socket, or invalid response can follow a successful commit.
        const observed = await findUser(userId, requestId).catch(() => null);
        if (!observed || observed.displayName !== displayName || observed.phone !== phone ||
            observed.email !== null || observed.address !== null || observed.image !== null) {
            logger.warn(operation, "Registration User creation outcome requires reconciliation");
            throw error;
        }
    }

    try {
        await createCustomerAccount({ id: accountId, userId, username, passwordHash });
    } catch (error) {
        const observed = await accountById(accountId).catch(() => null);
        if (observed?.userId === userId && observed.username === username &&
            observed.role === "CUSTOMER" && observed.passwordHash === passwordHash) {
            return { userId, username };
        }

        logger.error(operation, "Registration requires manual reconciliation before any profile cleanup");
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            const conflicting = await accountByUsername(username).catch(() => null);
            if (conflicting && conflicting.id !== accountId) throw duplicateUsername();
        }
        throw new AppError(500, "REGISTRATION_FAILED", "Registration could not be completed");
    }
    return { userId, username };
}
