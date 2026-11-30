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

export type Credentials = z.output<typeof credentialsBody>;
export type OtpInput = z.output<typeof otpVerificationBody>;
export type Registration = z.output<typeof registrationBody>;
