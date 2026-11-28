import app from "./app";
import { env } from "./config/env";
import { logger } from "./config/logger";
import prisma from "./config/prisma";

async function startServer() {
    try {
        await prisma.$connect();
    } catch {
        logger.error("Prisma initialization failed");
        process.exitCode = 1;
        return;
    }

    app.listen(env.PORT, (error?: Error) => {
        if (error) {
            logger.error({ port: env.PORT }, "HTTP server failed to listen");
            process.exitCode = 1;
            return;
        }

        logger.info({ port: env.PORT }, "HTTP server listening");
    });
}

startServer();
