import { internalCommunicationSchema, parseEnvironment, serverEnvironmentSchema } from "@fruit-management/shared";
import { config } from "dotenv";
import { z } from "zod";

config({ quiet: true });

const optionalCredential = (schema: z.ZodString) => z.preprocess(
    (value) => value === "" ? undefined : value,
    schema.optional(),
);
const cloudinaryKeys = ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"] as const;

const userEnvironmentSchema = serverEnvironmentSchema.extend({
    ...internalCommunicationSchema.shape,
    PORT: serverEnvironmentSchema.shape.PORT.prefault("3002"),
    DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/, hostname: /.+/ }),
    AUTH_SERVICE_URL: z.url({ protocol: /^https?$/, hostname: /.+/ }).prefault("http://localhost:3001"),
    CLOUDINARY_CLOUD_NAME: optionalCredential(z.string().regex(/^[a-z0-9_-]+$/)),
    CLOUDINARY_API_KEY: optionalCredential(z.string().regex(/^\d+$/)),
    CLOUDINARY_API_SECRET: optionalCredential(z.string().regex(/^[!-~]+$/)),
}).superRefine((value, context) => {
    if (cloudinaryKeys.some((key) => value[key] !== undefined)) {
        for (const key of cloudinaryKeys) {
            if (value[key] === undefined) {
                context.addIssue({ code: "custom", path: [key], message: "Required when Cloudinary is configured" });
            }
        }
    }
});

export const env = parseEnvironment(userEnvironmentSchema, process.env);
