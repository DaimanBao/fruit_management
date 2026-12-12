import { AppError, sendSuccess } from "@fruit-management/shared";
import type { Request, Response } from "express";
import { carryRefreshWindow, countSessionRefresh } from "../middlewares/auth-rate-limit";
import { clearRefreshCookie, readRefreshCookie, setRefreshCookie } from "../middlewares/session-cookie";
import { completeLogin, login } from "../services/login.service";
import { register, requestRegistrationOtp } from "../services/registration.service";
import type { SessionType } from "../services/session-policy";
import { activeRefreshSession, invalidRefresh, refreshHash, revokeRefreshToken, rotateRefreshToken } from "../services/token.service";
import { noFieldsBody, otpVerificationBody, registrationBody, registrationOtpBody } from "../validators/auth.validator";

export async function requestRegistrationCode(request: Request, response: Response) {
    const { username, phone } = registrationOtpBody.parse(request.body);
    const challenge = await requestRegistrationOtp(username, phone, response.locals.requestId);
    sendSuccess(response, "Verification code requested", challenge);
}

export async function completeRegistration(request: Request, response: Response) {
    const input = registrationBody.parse(request.body);
    sendSuccess(response, "Registration completed", await register(input, response.locals.requestId), 201);
}

export function authController(sessionType: SessionType) {
    return {
        async login(_request: Request, response: Response) {
            const credentials = response.locals.authCredentials;
            if (!credentials) throw new Error("Missing validated credentials");
            try {
                const result = await login(credentials, sessionType, response.locals.requestId);
                if ("token" in result) {
                    setRefreshCookie(response, sessionType, result.token);
                    sendSuccess(response, "Login completed", result.data);
                    return;
                }
                sendSuccess(response, "Verification code requested", result);
            } catch (error) {
                response.locals.passwordFailed = error instanceof AppError && error.errorCode === "INVALID_CREDENTIALS";
                throw error;
            }
        },

        async verify(request: Request, response: Response) {
            const input = otpVerificationBody.parse(request.body);
            const { token, data } = await completeLogin(input, sessionType, response.locals.requestId);
            setRefreshCookie(response, sessionType, token);
            sendSuccess(response, "Login completed", data);
        },

        async refresh(request: Request, response: Response) {
            noFieldsBody.parse(request.body);
            const cookie = readRefreshCookie(request, sessionType);
            if (!cookie) throw invalidRefresh();
            const tokenHash = refreshHash(cookie);
            const session = await activeRefreshSession(tokenHash, sessionType);
            response.locals.validRefreshSession = true;
            const retry = countSessionRefresh(tokenHash);
            if (retry !== undefined) {
                response.setHeader("Retry-After", retry);
                throw new AppError(429, "RATE_LIMIT_EXCEEDED", "Too many requests");
            }
            const { token, data } = await rotateRefreshToken(session, sessionType);
            carryRefreshWindow(tokenHash, refreshHash(token));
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
