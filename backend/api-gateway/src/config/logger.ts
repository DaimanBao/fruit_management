import { createLogger } from "@fruit-management/shared";
import { env } from "./env";

export const logger = createLogger({
    service: "api-gateway",
    environment: env.NODE_ENV,
    level: env.LOG_LEVEL,
});
