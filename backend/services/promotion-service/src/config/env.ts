import { internalCommunicationSchema, parseEnvironment, serverEnvironmentSchema } from "@fruit-management/shared";
import { config } from "dotenv";
import { z } from "zod";

config({ quiet: true });

const promotionEnvironmentSchema = serverEnvironmentSchema.extend({
    ...internalCommunicationSchema.shape,
    PORT: serverEnvironmentSchema.shape.PORT.prefault("3006"),
    DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/, hostname: /.+/ }),
    PRODUCT_SERVICE_URL: z.url({ protocol: /^https?$/ }).refine((value) => {
        const url = URL.parse(value);
        return url !== null && !url.username && !url.password && !url.search && !url.hash;
    }, "Expected an HTTP(S) service base URL without credentials, query, or fragment"),
});

export const env = parseEnvironment(promotionEnvironmentSchema, process.env);
