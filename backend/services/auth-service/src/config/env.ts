import { internalCommunicationSchema, parseEnvironment, serverEnvironmentSchema } from "@fruit-management/shared";
import { config } from "dotenv";
import { z } from "zod";

config({ quiet: true });

const secret = z.string().regex(/^[!-~]+$/).refine((value) => Buffer.byteLength(value) >= 32);
const httpUrl = z.url({ protocol: /^https?$/ });
const isOrigin = (value: string) => URL.parse(value)?.origin === value;
const corsOrigins = z.string()
    .transform((value) => value.split(",").map((origin) => origin.trim()))
    .pipe(z.array(httpUrl.refine(isOrigin)).min(1));
const optional = <Value>(schema: z.ZodType<Value>) =>
    z.preprocess((value) => value === "" ? undefined : value, schema.optional());
const smtpKeys = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "SMTP_FROM"] as const;

const authEnvironmentSchema = serverEnvironmentSchema.extend({
    ...internalCommunicationSchema.shape,
    PORT: serverEnvironmentSchema.shape.PORT.prefault("3001"),
    DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/, hostname: /.+/ }),
    JWT_ACCESS_SECRET: secret,
    OTP_HASH_SECRET: secret,
    JWT_ACCESS_EXPIRES_IN: z.literal("15m").default("15m"),
    JWT_ISSUER: z.literal("fruit-management-auth").default("fruit-management-auth"),
    JWT_AUDIENCE: z.literal("fruit-management-api").default("fruit-management-api"),
    REFRESH_TOKEN_EXPIRES_IN_DAYS: z.literal("7").default("7").transform(Number),
    SMTP_HOST: optional(z.string().min(1)),
    SMTP_PORT: z.preprocess((value) => value === "" || value === undefined ? undefined : Number(value), z.number().int().min(1).max(65535).optional()),
    SMTP_SECURE: z.preprocess((value) => value === "" || value === undefined ? undefined : value === "true" ? true : value === "false" ? false : value, z.boolean().optional()),
    SMTP_USER: optional(z.email()),
    SMTP_PASSWORD: optional(z.string().min(1)),
    SMTP_FROM: optional(z.email()),
    GOOGLE_CLIENT_ID: optional(z.string().min(1)),
    CORS_ORIGIN: optional(corsOrigins),
    USER_SERVICE_URL: httpUrl.refine((value) => {
        const url = URL.parse(value);
        return url !== null && !url.username && !url.password && !url.search && !url.hash && url.pathname === "/";
    }).default("http://localhost:3002"),
}).superRefine((value, context) => {
    if (value.JWT_ACCESS_SECRET === value.OTP_HASH_SECRET) {
        context.addIssue({ code: "custom", path: ["OTP_HASH_SECRET"], message: "Use an independent secret" });
    }
    if (smtpKeys.some((key) => value[key] !== undefined)) {
        for (const key of smtpKeys) {
            if (value[key] === undefined) {
                context.addIssue({ code: "custom", path: [key], message: "Required when SMTP is configured" });
            }
        }
    }
});

export const env = parseEnvironment(authEnvironmentSchema, process.env);
