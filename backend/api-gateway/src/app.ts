import { createErrorHandler, createRequestIdMiddleware, notFoundHandler, REQUEST_ID_HEADER } from "@fruit-management/shared";
import cors from "cors";
import express from "express";
import { env, serviceHealthEnabled } from "./config/env";
import { logger } from "./config/logger";
import { createServiceHealthHandler } from "./service-health";

const app = express();

app.use(createRequestIdMiddleware(logger));
app.use(cors({ origin: env.CORS_ORIGIN, exposedHeaders: [REQUEST_ID_HEADER] }));
app.use(express.json());

app.get("/health", (_request, response) => {
    response.status(200).json({ status: "ok", service: "api-gateway" });
});

if (serviceHealthEnabled) {
    app.get("/health/services", createServiceHealthHandler());
}

app.use(notFoundHandler);
app.use(createErrorHandler(logger));

export default app;
