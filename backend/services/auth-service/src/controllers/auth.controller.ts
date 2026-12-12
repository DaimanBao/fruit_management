import { AppError, sendSuccess } from "@fruit-management/shared";
import type { Request, Response } from "express";
import prisma from "../config/prisma";
import { clearRefreshCookie, readRefreshCookie, setRefreshCookie } from "../middlewares/session-cookie";
import { login } from "../services/login.service";
import { register, requestRegistrationOtp } from "../services/registration.service";
import type { SessionType } from "../services/session-policy";
import { activeRefreshSession, invalidRefresh, refreshHash, revokeRefreshToken, rotateRefreshToken } from "../services/token.service";
import { noFieldsBody, registrationBody, registrationOtpBody } from "../validators/auth.validator";

export async function requestRegistrationCode(request: Request, response: Response) {
    const { username, email } = registrationOtpBody.parse(request.body);
    const challenge = await requestRegistrationOtp(username, email, response.locals.requestId);
    sendSuccess(response, "Verification code requested", challenge);
}

export async function completeRegistration(request: Request, response: Response) {
    const input = registrationBody.parse(request.body);
    sendSuccess(response, "Registration completed", await register(input, response.locals.requestId), 201);
}

export async function listCustomerUserIds(_request: Request, response: Response) {
    const accounts = await prisma.account.findMany({
        where: { role: "CUSTOMER", deletedAt: null },
        select: { userId: true },
    });
    sendSuccess(response, "Customer user IDs retrieved", accounts.map((a) => a.userId));
}

export function authController(sessionType: SessionType) {
    return {
        async login(_request: Request, response: Response) {
            const credentials = response.locals.authCredentials;
            if (!credentials) throw new Error("Missing validated credentials");
            try {
                const result = await login(credentials, sessionType);
                setRefreshCookie(response, sessionType, result.token);
                sendSuccess(response, "Login completed", result.data);
            } catch (error) {
                response.locals.passwordFailed = error instanceof AppError && error.errorCode === "INVALID_CREDENTIALS";
                throw error;
            }
        },

        async refresh(request: Request, response: Response) {
            noFieldsBody.parse(request.body);
            const cookie = readRefreshCookie(request, sessionType);
            if (!cookie) throw invalidRefresh();
            const tokenHash = refreshHash(cookie);
            const session = await activeRefreshSession(tokenHash, sessionType);
            response.locals.validRefreshSession = true;
            const { token, data } = await rotateRefreshToken(session, sessionType);
            setRefreshCookie(response, sessionType, token);
            sendSuccess(response, "Access token renewed", data);
        },

        async logout(request: Request, response: Response) {
            noFieldsBody.parse(request.body);
            const cookie = readRefreshCookie(request, sessionType);
            if (cookie) await revokeRefreshToken(refreshHash(cookie), sessionType);
            clearRefreshCookie(response, sessionType);
            sendSuccess(response, "Logged out", null);
        },
    };
}
