import { AppError, sendSuccess } from "@fruit-management/shared";
import type { Request, RequestHandler } from "express";
import { setRefreshCookie } from "../middlewares/session-cookie";
import {
    changePassword,
    googleAuth,
    requestChangeEmailOtp,
    requestForgotPasswordOtp,
    verifyChangeEmailOtp,
    verifyForgotPasswordOtp,
} from "../services/advanced-auth.service";
import {
    changeEmailOtpBody,
    changeEmailVerifyBody,
    changePasswordBody,
    forgotPasswordOtpBody,
    forgotPasswordVerifyBody,
    googleAuthBody,
} from "../validators/auth.validator";

type AuthRequest = Request & { requestId?: string; userContext?: { accountId?: string } };

function requireAccountId(request: AuthRequest) {
    const accountId = request.userContext?.accountId;
    if (!accountId) throw new AppError(401, "UNAUTHORIZED", "Authentication context is required");
    return accountId;
}

export const handleGoogleAuth: RequestHandler = async (request, response) => {
    const req = request as AuthRequest;
    const { idToken } = googleAuthBody.parse(req.body);
    const result = await googleAuth(idToken, req.requestId);
    setRefreshCookie(response, "CLIENT", result.token);
    sendSuccess(response, result.created ? "Registration completed" : "Login completed", result.data, result.created ? 201 : 200);
};

export const handleForgotPasswordOtp: RequestHandler = async (request, response) => {
    const req = request as AuthRequest;
    const { email } = forgotPasswordOtpBody.parse(req.body);
    const data = await requestForgotPasswordOtp(email, req.requestId);
    sendSuccess(response, "OTP sent", data, 200);
};

export const handleForgotPasswordVerify: RequestHandler = async (request, response) => {
    const { challengeId, otp, newPassword } = forgotPasswordVerifyBody.parse(request.body);
    await verifyForgotPasswordOtp(challengeId, otp, newPassword);
    sendSuccess(response, "Password reset completed", null, 200);
};

export const handleChangePassword: RequestHandler = async (request, response) => {
    const req = request as AuthRequest;
    const { currentPassword, newPassword } = changePasswordBody.parse(req.body);
    await changePassword(requireAccountId(req), currentPassword, newPassword);
    sendSuccess(response, "Password updated", null, 200);
};

export const handleChangeEmailOtp: RequestHandler = async (request, response) => {
    const req = request as AuthRequest;
    const { email } = changeEmailOtpBody.parse(req.body);
    const data = await requestChangeEmailOtp(requireAccountId(req), email, req.requestId);
    sendSuccess(response, "OTP sent", data, 200);
};

export const handleChangeEmailVerify: RequestHandler = async (request, response) => {
    const req = request as AuthRequest;
    const { challengeId, otp, email } = changeEmailVerifyBody.parse(req.body);
    const data = await verifyChangeEmailOtp(requireAccountId(req), challengeId, otp, email, req.requestId);
    sendSuccess(response, "Email updated", data, 200);
};
