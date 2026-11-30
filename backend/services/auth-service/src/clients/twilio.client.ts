import { AppError } from "@fruit-management/shared";
import twilio from "twilio";
import { env } from "../config/env";

const client = env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_PHONE_NUMBER
    ? twilio(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN, { timeout: 8_000, autoRetry: false })
    : undefined;

export async function sendSmsOtp(target: string, code: string): Promise<void> {
    try {
        if (!client || !env.TWILIO_PHONE_NUMBER) throw new Error("SMS is not configured");
        const message = await client.messages.create({
            to: target,
            from: env.TWILIO_PHONE_NUMBER,
            body: "Your Fruit Management verification code is " + code + ". It expires in 5 minutes.",
        });
        if (!message.sid || !["accepted", "queued", "sending", "sent", "delivered"].includes(message.status)) {
            throw new Error("SMS was not accepted");
        }
    } catch {
        throw new AppError(502, "OTP_DELIVERY_FAILED", "Verification code could not be sent");
    }
}
