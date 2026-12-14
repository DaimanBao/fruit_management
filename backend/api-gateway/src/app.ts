import { createErrorHandler, createRequestIdMiddleware, notFoundHandler, REQUEST_ID_HEADER } from "@fruit-management/shared";
import cors from "cors";
import express from "express";
import { env, serviceHealthEnabled } from "./config/env";
import { logger } from "./config/logger";
import { sanitizeClientHeaders } from "./middleware/header-sanitization";
import { createApiProxyHandler, rejectInternalNamespace } from "./proxy/api-proxy";
import { createServiceHealthHandler } from "./service-health";

const app = express();

app.use(createRequestIdMiddleware(logger));
app.use(sanitizeClientHeaders);
app.use("/internal", rejectInternalNamespace);
app.use(cors({
    origin: (origin, callback) => callback(null, origin === undefined || env.CORS_ORIGIN.includes(origin)),
    allowedHeaders: ["Authorization", "Content-Type", "Idempotency-Key", REQUEST_ID_HEADER],
    credentials: true,
    exposedHeaders: [REQUEST_ID_HEADER],
    preflightContinue: true,
}));

app.get("/health", (_request, response) => {
    response.status(200).json({ status: "ok", service: "api-gateway" });
});

if (serviceHealthEnabled) {
    app.get("/health/services", createServiceHealthHandler());
}

app.use(createApiProxyHandler());
app.use(notFoundHandler);
app.use(createErrorHandler(logger));

export default app;
