import { createInternalClient, REQUEST_ID_HEADER } from "@fruit-management/shared";
import type { RequestHandler } from "express";
import { z } from "zod";
import { env } from "./config/env";

const healthTimeoutMs = 2000;
const healthPayload = z.object({ status: z.literal("ok"), service: z.string() });

export function createServiceHealthHandler(): RequestHandler {
    const upstreams = [
        ["auth", "Auth Service", env.AUTH_SERVICE_URL],
        ["user", "User Service", env.USER_SERVICE_URL],
        ["product", "Product Service", env.PRODUCT_SERVICE_URL],
        ["order", "Order Service", env.ORDER_SERVICE_URL],
        ["payment", "Payment Service", env.PAYMENT_SERVICE_URL],
        ["promotion", "Promotion Service", env.PROMOTION_SERVICE_URL],
    ] as const;
    const checks = upstreams.map(([name, service, baseURL]) => ({
        name,
        service,
        client: createInternalClient({ baseURL, internalApiKey: env.INTERNAL_API_KEY, timeout: healthTimeoutMs }),
    }));

    return async (_request, response) => {
        const results = await Promise.all(checks.map(async ({ name, service, client }) => {
            try {
                const upstream = await client.get<unknown>("/health", {
                    headers: { [REQUEST_ID_HEADER]: response.locals.requestId },
                    signal: AbortSignal.timeout(healthTimeoutMs),
                    maxContentLength: 1024,
                });
                const payload = healthPayload.safeParse(upstream.data);
                if (upstream.status === 200 && payload.success && payload.data.service === service) {
                    return [name, "ok"] as const;
                }
            } catch {
                // The aggregate exposes availability only.
            }
            return [name, "unavailable"] as const;
        }));

        const available = results.every(([, status]) => status === "ok");
        response.set("Cache-Control", "no-store").status(available ? 200 : 503).json({
            status: available ? "ok" : "degraded",
            services: Object.fromEntries(results),
        });
    };
}
