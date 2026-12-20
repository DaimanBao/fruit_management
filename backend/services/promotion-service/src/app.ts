import { createDatabaseHealthHandler, createErrorHandler, createRequestIdMiddleware, notFoundHandler, requireInternalApiKey } from "@fruit-management/shared";
import express from "express";
import { env } from "./config/env";
import { logger } from "./config/logger";
import prisma from "./config/prisma";
import { clientPromotions, managementPromotions, servicePromotions } from "./routes/promotion.routes";

const app = express();

app.use(createRequestIdMiddleware(logger));
app.use(
    ["/internal/client", "/internal/management", "/internal/service"],
    requireInternalApiKey(env.INTERNAL_API_KEY),
);
app.use(express.json());

app.get("/health", createDatabaseHealthHandler("Promotion Service", () => prisma.$queryRaw`SELECT 1`, logger));

app.use("/internal/client/promotions", clientPromotions);
app.use("/internal/management/promotions", managementPromotions);
app.use("/internal/service/promotions", servicePromotions);

app.use(notFoundHandler);
app.use(createErrorHandler(logger));

export default app;
