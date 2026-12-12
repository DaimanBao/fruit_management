import { requireUserContext } from "@fruit-management/shared";
import cookieParser from "cookie-parser";
import { Router, type ErrorRequestHandler } from "express";
import {
    handleChangeEmailOtp,
    handleChangeEmailVerify,
    handleChangePassword,
    handleChangePhoneOtp,
    handleChangePhoneVerify,
    handleForgotPasswordGoogle,
    handleForgotPasswordOtp,
    handleForgotPasswordVerify,
    handleGoogleAuth,
    handleLinkGoogle,
    handleUnlinkEmail,
    handleUnlinkGoogle,
} from "../controllers/advanced-auth.controller";
import { authController, completeRegistration, requestRegistrationCode } from "../controllers/auth.controller";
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
        router.post("/login/verify", controller.verify);
        router.post("/google", registrationLimit, handleGoogleAuth);
        router.post("/password/forgot/otp", registrationLimit, handleForgotPasswordOtp);
        router.post("/password/forgot/verify", handleForgotPasswordVerify);
        router.post("/password/forgot/google", registrationLimit, handleForgotPasswordGoogle);

        const customerOnly = requireUserContext("CUSTOMER");
        router.post("/google/link", customerOnly, handleLinkGoogle);
        router.delete("/google/link", customerOnly, handleUnlinkGoogle);
        router.post("/password/change", customerOnly, handleChangePassword);
        router.post("/phone/change/otp", customerOnly, handleChangePhoneOtp);
        router.post("/phone/change/verify", customerOnly, handleChangePhoneVerify);
        router.post("/email/change/otp", customerOnly, handleChangeEmailOtp);
        router.post("/email/change/verify", customerOnly, handleChangeEmailVerify);
        router.delete("/email", customerOnly, handleUnlinkEmail);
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
