import { createLogger } from "@fruit-management/shared";
import { env } from "./env";

export const logger = createLogger({
    service: "payment-service",
    environment: env.NODE_ENV,
    level: env.LOG_LEVEL,
});
