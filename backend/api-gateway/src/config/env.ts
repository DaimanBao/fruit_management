import { internalCommunicationSchema, parseEnvironment, serverEnvironmentSchema } from "@fruit-management/shared";
import { config } from "dotenv";
import { z } from "zod";

config({ quiet: true });

const upstreamUrl = z.url({ protocol: /^https?$/ });
const serviceUrl = upstreamUrl.refine((value) => {
    const url = URL.parse(value);
    return url !== null && !url.username && !url.password && !url.search && !url.hash;
}, "Expected an HTTP(S) service base URL without credentials, query, or fragment");
const jwtSecret = z.string()
    .regex(/^[!-~]+$/)
    .refine((value) => Buffer.byteLength(value) >= 32, "Expected at least 32 bytes");
const corsOrigins = z.string()
    .transform((value) => value.split(",").map((origin) => origin.trim()))
    .pipe(z.array(upstreamUrl.refine((value) => URL.parse(value)?.origin === value, "Expected an HTTP(S) origin")).min(1));
const gatewayEnvironmentSchema = serverEnvironmentSchema.extend({
    ...internalCommunicationSchema.shape,
    PORT: serverEnvironmentSchema.shape.PORT.prefault("3000"),
    CORS_ORIGIN: corsOrigins,
    JWT_ACCESS_SECRET: jwtSecret,
    JWT_ISSUER: z.string().min(1).default("fruit-management-auth"),
    JWT_AUDIENCE: z.string().min(1).default("fruit-management-api"),
    AUTH_SERVICE_URL: serviceUrl,
    USER_SERVICE_URL: serviceUrl,
    PRODUCT_SERVICE_URL: serviceUrl,
    ORDER_SERVICE_URL: serviceUrl,
    PAYMENT_SERVICE_URL: serviceUrl,
    PROMOTION_SERVICE_URL: serviceUrl,
});

export const env = parseEnvironment(gatewayEnvironmentSchema, process.env);
export const serviceHealthEnabled = process.env.NODE_ENV === "development";
