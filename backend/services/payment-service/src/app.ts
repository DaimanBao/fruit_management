import { createDatabaseHealthHandler, createErrorHandler, createRequestIdMiddleware, notFoundHandler, requireInternalApiKey } from "@fruit-management/shared";
import express from "express";
import { env } from "./config/env";
import { logger } from "./config/logger";
import prisma from "./config/prisma";
import { clientPayments, managementPayments, servicePayments } from "./routes/payment.routes";

const app = express();

app.use(createRequestIdMiddleware(logger));
app.use(
    ["/internal/client", "/internal/management", "/internal/service"],
    requireInternalApiKey(env.INTERNAL_API_KEY),
);
app.use(express.json());

app.get("/health", createDatabaseHealthHandler("Payment Service", () => prisma.$queryRaw`SELECT 1`, logger));

app.use("/internal/client/payments", clientPayments);
app.use("/internal/management/payments", managementPayments);
app.use("/internal/service/payments", servicePayments);

app.use(notFoundHandler);
app.use(createErrorHandler(logger));

export default app;
