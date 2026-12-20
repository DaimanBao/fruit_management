import { createDatabaseHealthHandler, createErrorHandler, createRequestIdMiddleware, notFoundHandler, requireInternalApiKey } from "@fruit-management/shared";
import express from "express";
import { env } from "./config/env";
import { logger } from "./config/logger";
import prisma from "./config/prisma";
import { clientUsers, managementUsers, serviceUsers } from "./routes/user.routes";

const app = express();

app.use(createRequestIdMiddleware(logger));
app.use(
    ["/internal/client", "/internal/management", "/internal/service"],
    requireInternalApiKey(env.INTERNAL_API_KEY),
);
app.use(express.json());

app.get("/health", createDatabaseHealthHandler("User Service", () => prisma.$queryRaw`SELECT 1`, logger));

app.use("/internal/client/users", clientUsers);
app.use("/internal/management/users", managementUsers);
app.use("/internal/service/users", serviceUsers);

app.use(notFoundHandler);
app.use(createErrorHandler(logger));

export default app;
