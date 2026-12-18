import { AppError } from "@fruit-management/shared";
import nodemailer from "nodemailer";
import { env } from "../config/env";
import { logger } from "../config/logger";

const transporter = env.SMTP_HOST && env.SMTP_PORT && env.SMTP_USER && env.SMTP_PASSWORD && env.SMTP_FROM
    ? nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE ?? false,
        auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
        connectionTimeout: 8_000,
        greetingTimeout: 8_000,
        socketTimeout: 8_000,
    })
    : undefined;

export async function sendEmailOtp(target: string, code: string): Promise<void> {
    if (!transporter || !env.SMTP_FROM) {
        if (env.NODE_ENV !== "production") {
            logger.info({ target, otp: code }, "[DEV] SMTP not configured - OTP code");
            return;
        }
        throw new AppError(502, "OTP_DELIVERY_FAILED", "Verification code could not be sent");
    }

    try {
        await transporter.sendMail({
            from: env.SMTP_FROM,
            to: target,
            subject: "Fruit Management Verification Code",
            text: "Your Fruit Management verification code is " + code + ". It expires in 5 minutes.",
        });
    } catch {
        throw new AppError(502, "OTP_DELIVERY_FAILED", "Verification code could not be sent");
    }
}
