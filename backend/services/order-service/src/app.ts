import { createDatabaseHealthHandler, createErrorHandler, createRequestIdMiddleware, notFoundHandler, requireInternalApiKey } from "@fruit-management/shared";
import express from "express";
import { env } from "./config/env";
import { logger } from "./config/logger";
import prisma from "./config/prisma";
import { clientCart, clientOrders, managementOrders, serviceOrders } from "./routes/order.routes";

const app = express();

app.use(createRequestIdMiddleware(logger));
app.use(
    ["/internal/client", "/internal/management", "/internal/service"],
    requireInternalApiKey(env.INTERNAL_API_KEY),
);
app.use(express.json());

app.get("/health", createDatabaseHealthHandler("Order Service", () => prisma.$queryRaw`SELECT 1`, logger));
app.use("/internal/client/cart", clientCart);
app.use("/internal/client/orders", clientOrders);
app.use("/internal/management/orders", managementOrders);
app.use("/internal/service/orders", serviceOrders);

app.use(notFoundHandler);
app.use(createErrorHandler(logger));

export default app;
