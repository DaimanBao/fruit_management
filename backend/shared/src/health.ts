import type { RequestHandler } from "express";
import type { Logger } from "pino";

export const DATABASE_READINESS_TIMEOUT_MS = 1500;

export function createDatabaseHealthHandler(
    service: string,
    checkDatabase: () => PromiseLike<unknown>,
    logger: Logger,
): RequestHandler {
    let pendingCheck: Promise<boolean> | undefined;

    return async (_request, response) => {
        if (!pendingCheck) {
            const { requestId } = response.locals;
            pendingCheck = new Promise<boolean>((resolve) => {
                const timeout = setTimeout(() => {
                    logger.warn({ requestId }, "Database readiness check timed out");
                    resolve(false);
                }, DATABASE_READINESS_TIMEOUT_MS);

                // Keep one check in flight even if its HTTP deadline expires.
                void Promise.resolve().then(checkDatabase).then(
                    () => resolve(true),
                    () => {
                        logger.warn({ requestId }, "Database readiness check failed");
                        resolve(false);
                    },
                ).finally(() => {
                    clearTimeout(timeout);
                    pendingCheck = undefined;
                });
            });
        }

        const ready = await pendingCheck;
        response.set("Cache-Control", "no-store").status(ready ? 200 : 503)
            .json({ status: ready ? "ok" : "unavailable", service });
    };
}
