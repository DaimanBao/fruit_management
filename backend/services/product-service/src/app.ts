import { createDatabaseHealthHandler, createErrorHandler, createRequestIdMiddleware, notFoundHandler, requireInternalApiKey } from "@fruit-management/shared";
import express from "express";
import { env } from "./config/env";
import { logger } from "./config/logger";
import prisma from "./config/prisma";
import { clientProducts, managementProducts, serviceProducts } from "./routes/product.routes";

const app = express();

app.use(createRequestIdMiddleware(logger));
app.use(
    ["/internal/client", "/internal/management", "/internal/service"],
    requireInternalApiKey(env.INTERNAL_API_KEY),
);
app.use(express.json());

app.get("/health", createDatabaseHealthHandler("Product Service", () => prisma.$queryRaw`SELECT 1`, logger));

app.use("/internal/client/products", clientProducts);
app.use("/internal/management", managementProducts);
app.use("/internal/service/products", serviceProducts);

app.use(notFoundHandler);
app.use(createErrorHandler(logger));

export default app;
