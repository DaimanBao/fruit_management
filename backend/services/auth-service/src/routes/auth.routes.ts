import cookieParser from "cookie-parser";
import { Router, type ErrorRequestHandler } from "express";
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
    router.post("/login/verify", controller.verify);
    router.post("/refresh", requireCookieOrigin, cookies, refreshAddressLimit, controller.refresh);
    router.post("/logout", requireCookieOrigin, cookies, controller.logout);
    const retryAfter: ErrorRequestHandler = (error, _request, response, next) => {
        if (error instanceof OtpRateLimitError) response.setHeader("Retry-After", error.retryAfter);
        next(error);
    };
    router.use(retryAfter);
    return router;
}
