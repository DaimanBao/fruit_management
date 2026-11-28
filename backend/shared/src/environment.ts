import { z } from "zod";

export const DEFAULT_INTERNAL_HTTP_TIMEOUT_MS = 5000;
export const internalHttpTimeoutSchema = z.int().positive().max(2_147_483_647);
export const internalApiKeySchema = z.string().regex(/^[\x21-\x2b\x2d-\x7e]+$/);

export const internalCommunicationSchema = z.object({
    INTERNAL_API_KEY: internalApiKeySchema,
    INTERNAL_HTTP_TIMEOUT_MS: z.string().regex(/^\d+$/).transform(Number)
        .pipe(internalHttpTimeoutSchema).default(DEFAULT_INTERNAL_HTTP_TIMEOUT_MS),
});

export const serverEnvironmentSchema = z.object({
    PORT: z.string().regex(/^\d+$/).transform(Number).pipe(z.int().min(1).max(65535)),
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).optional(),
});

export function parseEnvironment<Schema extends z.ZodType>(
    schema: Schema,
    environment: NodeJS.ProcessEnv,
): z.output<Schema> {
    const result = schema.safeParse(environment);
    if (result.success) {
        return result.data;
    }

    // Report schema field names only. Raw validation errors can include configuration values.
    const invalidKeys = [...new Set(result.error.issues.map((issue) => String(issue.path[0] ?? "environment")))];
    throw new Error(`Invalid environment configuration: ${invalidKeys.join(", ")}`);
}
