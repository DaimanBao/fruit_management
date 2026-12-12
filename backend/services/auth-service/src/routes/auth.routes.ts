import { requireUserContext } from "@fruit-management/shared";
import cookieParser from "cookie-parser";
import { Router, type ErrorRequestHandler } from "express";
import {
    handleChangeEmailOtp,
    handleChangeEmailVerify,
    handleChangePassword,
    handleForgotPasswordOtp,
    handleForgotPasswordVerify,
    handleGoogleAuth,
} from "../controllers/advanced-auth.controller";
import {
    authController,
    completeRegistration,
    listCustomerUserIds,
    requestRegistrationCode,
} from "../controllers/auth.controller";
import { parseCredentials, passwordLimit, refreshAddressLimit, registrationLimit } from "../middlewares/auth-rate-limit";
import { requireCookieOrigin } from "../middlewares/session-cookie";
import { OtpRateLimitError } from "../services/otp.service";
import type { SessionType } from "../services/session-policy";

export function authRoutes(sessionType: SessionType) {
    const router = Router();
    const controller = authController(sessionType);
    const cookies = cookieParser();

    if (sessionType === "CLIENT") {
        router.post("/register/otp", registrationLimit, requestRegistrationCode);
        router.post("/register", registrationLimit, completeRegistration);
    }
    router.post("/login", parseCredentials, passwordLimit, controller.login);
    if (sessionType === "CLIENT") {
        router.post("/google", registrationLimit, handleGoogleAuth);
        router.post("/password/forgot/otp", registrationLimit, handleForgotPasswordOtp);
        router.post("/password/forgot/verify", handleForgotPasswordVerify);

        const customerOnly = requireUserContext("CUSTOMER");
        router.post("/password/change", customerOnly, handleChangePassword);
        router.post("/email/change/otp", customerOnly, handleChangeEmailOtp);
        router.post("/email/change/verify", customerOnly, handleChangeEmailVerify);
    }
    router.post("/refresh", requireCookieOrigin, cookies, refreshAddressLimit, controller.refresh);
    router.post("/logout", requireCookieOrigin, cookies, controller.logout);

    const retryAfter: ErrorRequestHandler = (error, _request, response, next) => {
        if (error instanceof OtpRateLimitError) response.setHeader("Retry-After", error.retryAfter);
        next(error);
    };
    router.use(retryAfter);
    return router;
}

export function internalAuthRoutes() {
    const router = Router();
    router.get("/accounts/customers", listCustomerUserIds);
    return router;
}
