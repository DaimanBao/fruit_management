import { internalCommunicationSchema, parseEnvironment, serverEnvironmentSchema } from "@fruit-management/shared";
import { config } from "dotenv";
import { z } from "zod";

config({ quiet: true });

const paymentEnvironmentSchema = serverEnvironmentSchema.extend({
    ...internalCommunicationSchema.shape,
    PORT: serverEnvironmentSchema.shape.PORT.prefault("3005"),
    DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/, hostname: /.+/ }),
    ORDER_SERVICE_URL: z.url({ protocol: /^https?$/ }).optional(),
});

export const env = parseEnvironment(paymentEnvironmentSchema, process.env);
