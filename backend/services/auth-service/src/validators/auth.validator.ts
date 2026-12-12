import { displayNameSchema, phoneSchema } from "@fruit-management/shared";
import { z } from "zod";

const username = z.string().trim().min(3).max(30).regex(/^[A-Za-z0-9_]+$/).toLowerCase();
const password = z.string().refine((value) => {
    const length = [...value].length;
    return length >= 8 && length <= 128;
});
const otpFields = { challengeId: z.uuid().transform((id) => id.toLowerCase()), otp: z.string().regex(/^\d{6}$/) };
export const credentialsBody = z.strictObject({ username, password });
export const otpVerificationBody = z.strictObject(otpFields);
export const registrationOtpBody = z.strictObject({ username, phone: phoneSchema });
export const registrationBody = z.strictObject({
    ...otpFields, username, password, displayName: displayNameSchema, phone: phoneSchema,
});
export const noFieldsBody = z.strictObject({}).optional();

const email = z.string().trim().toLowerCase().max(150).pipe(z.email());
const idToken = z.string().trim().min(1).max(4096);

export const googleAuthBody = z.strictObject({ idToken });
export const forgotPasswordOtpBody = z.strictObject({
    identifier: z.string().trim().min(1).max(150),
    channel: z.enum(["SMS", "EMAIL"]),
});
export const forgotPasswordVerifyBody = z.strictObject({
    ...otpFields,
    newPassword: password,
});
export const forgotPasswordGoogleBody = z.strictObject({
    idToken,
    newPassword: password,
});
export const changePasswordBody = z.strictObject({
    currentPassword: password.optional(),
    newPassword: password,
});
export const changePhoneOtpBody = z.strictObject({ phone: phoneSchema });
export const changePhoneVerifyBody = z.strictObject({ ...otpFields, phone: phoneSchema });
export const changeEmailOtpBody = z.strictObject({ email });
export const changeEmailVerifyBody = z.strictObject({ ...otpFields, email });

export type Credentials = z.output<typeof credentialsBody>;
export type OtpInput = z.output<typeof otpVerificationBody>;
export type Registration = z.output<typeof registrationBody>;
