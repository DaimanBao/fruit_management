import { createDatabaseHealthHandler, createErrorHandler, createRequestIdMiddleware, notFoundHandler, requireInternalApiKey } from "@fruit-management/shared";
import express from "express";
import { env } from "./config/env";
import { logger } from "./config/logger";
import prisma from "./config/prisma";
import { authRoutes, internalAuthRoutes } from "./routes/auth.routes";
import { customerManagementRoutes, staffManagementRoutes } from "./routes/management-accounts.routes";

const app = express();

app.use(createRequestIdMiddleware(logger));
app.use(
    ["/internal/client", "/internal/management", "/internal/service"],
    requireInternalApiKey(env.INTERNAL_API_KEY),
);
app.use(["/internal/client/auth", "/internal/management/auth"], (_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
});
app.use(express.json());

app.get("/health", createDatabaseHealthHandler("Auth Service", () => prisma.$queryRaw`SELECT 1`, logger));
app.use("/internal/client/auth", authRoutes("CLIENT"));
app.use("/internal/management/auth", authRoutes("MANAGEMENT"));
app.use("/internal/management/staff", staffManagementRoutes());
app.use("/internal/management/customers", customerManagementRoutes());
app.use("/internal/service", internalAuthRoutes());

app.use(notFoundHandler);
app.use(createErrorHandler(logger));

export default app;
