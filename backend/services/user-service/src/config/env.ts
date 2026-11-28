import { internalCommunicationSchema, parseEnvironment, serverEnvironmentSchema } from "@fruit-management/shared";
import { config } from "dotenv";
import { z } from "zod";

config({ quiet: true });

const userEnvironmentSchema = serverEnvironmentSchema.extend({
    ...internalCommunicationSchema.shape,
    PORT: serverEnvironmentSchema.shape.PORT.prefault("3002"),
    DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/, hostname: /.+/ }),
});

export const env = parseEnvironment(userEnvironmentSchema, process.env);
