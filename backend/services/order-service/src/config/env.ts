import { internalCommunicationSchema, parseEnvironment, serverEnvironmentSchema } from "@fruit-management/shared";
import { config } from "dotenv";
import { z } from "zod";

config({ quiet: true });

const orderEnvironmentSchema = serverEnvironmentSchema.extend({
    ...internalCommunicationSchema.shape,
    PORT: serverEnvironmentSchema.shape.PORT.prefault("3004"),
    DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/, hostname: /.+/ }),
    USER_SERVICE_URL: z.url({ protocol: /^https?$/, hostname: /.+/ }).default("http://localhost:3002"),
    PRODUCT_SERVICE_URL: z.url({ protocol: /^https?$/, hostname: /.+/ }).default("http://localhost:3003"),
    PROMOTION_SERVICE_URL: z.url({ protocol: /^https?$/, hostname: /.+/ }).default("http://localhost:3006"),
    PAYMENT_SERVICE_URL: z.url({ protocol: /^https?$/, hostname: /.+/ }).default("http://localhost:3005"),
});

export const env = parseEnvironment(orderEnvironmentSchema, process.env);
