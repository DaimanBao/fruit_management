import { AppError } from "@fruit-management/shared";
import { randomUUID } from "node:crypto";
import { createUser, findUserByEmail } from "../clients/user.client";
import prisma from "../config/prisma";
import { accountByUsername, createCustomerAccount } from "../repositories/auth.repository";
import type { Registration } from "../validators/auth.validator";
import { consumeOtp, issueOtp, lockOtp } from "./otp.service";
import { hashPassword } from "./password.service";

function duplicateUsername(): AppError {
    return new AppError(409, "USERNAME_ALREADY_EXISTS", "Username is already in use");
}

function duplicateEmail(): AppError {
    return new AppError(409, "EMAIL_ALREADY_EXISTS", "Email is already in use");
}

async function ensureUsernameAndEmailAvailable(username: string, email: string, requestId?: string): Promise<void> {
    if (await accountByUsername(username)) throw duplicateUsername();
    if (await findUserByEmail(email, requestId)) throw duplicateEmail();
}

export async function requestRegistrationOtp(username: string, email: string, requestId?: string) {
    await ensureUsernameAndEmailAvailable(username, email, requestId);
    return issueOtp({ purpose: "REGISTER", target: email, accountId: null }, requestId);
}

export async function register(input: Registration, requestId?: string) {
    const { username, email, displayName } = input;
    await ensureUsernameAndEmailAvailable(username, email, requestId);

    const failure = await prisma.$transaction(async (transaction) => {
        const challenge = await lockOtp(transaction, input.challengeId);
        return consumeOtp(transaction, challenge, { purpose: "REGISTER", target: email, accountId: null }, input);
    });
    if (failure) throw failure;

    const passwordHash = await hashPassword(input.password);
    const accountId = randomUUID();
    const userId = randomUUID();

    await createUser({ id: userId, displayName, email, phone: null }, requestId);
    await createCustomerAccount({ id: accountId, userId, username, passwordHash });

    return { userId, username };
}
