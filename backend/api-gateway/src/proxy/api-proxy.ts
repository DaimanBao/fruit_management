import { sendError } from "@fruit-management/shared";
import type { Request, RequestHandler, Response } from "express";
import { ServerResponse } from "node:http";
import { Socket } from "node:net";
import { env } from "../config/env";
import { logger } from "../config/logger";
import { authenticateApiRequest } from "../middleware/access-token";
import type { ApiNamespace, GatewayRoute, GatewayService } from "./route-policy";
import { isAllowedPreflightPath, resolveGatewayRoute } from "./route-policy";

const serviceUrls: Record<GatewayService, string> = {
    auth: env.AUTH_SERVICE_URL,
    user: env.USER_SERVICE_URL,
    product: env.PRODUCT_SERVICE_URL,
    order: env.ORDER_SERVICE_URL,
    payment: env.PAYMENT_SERVICE_URL,
    promotion: env.PROMOTION_SERVICE_URL,
};

const timedOutRequests = new WeakSet<Request>();

function getNamespace(request: { originalUrl: string }): ApiNamespace {
    return request.originalUrl.startsWith("/api/client/") ? "client" : "management";
}

function rewriteUpstreamPath(route: GatewayRoute, originalUrl: string): string {
    const queryIndex = originalUrl.indexOf("?");
    const pathname = queryIndex < 0 ? originalUrl : originalUrl.slice(0, queryIndex);
    const query = queryIndex < 0 ? "" : originalUrl.slice(queryIndex);
    if (route.upstreamPath) return `${route.upstreamPath}${query}`;
    return `${pathname.replace(/^\/api\//, "/internal/")}${query}`;
}

function getTimeoutStatus(error: NodeJS.ErrnoException, request: Request): 502 | 504 {
    return error.code === "ETIMEDOUT" || error.code === "ECONNABORTED" || timedOutRequests.has(request)
        ? 504
        : 502;
}

function writeProxyError(
    error: Error,
    request: Request | undefined,
    response: Response | Socket | undefined,
): void {
    if (!request || !response) {
        logger.error({ errorCode: "BAD_GATEWAY" }, "API Gateway proxy failed without an HTTP request context");
        return;
    }

    const requestId = String(
        response instanceof ServerResponse
            ? response.locals.requestId ?? ""
            : request.headers["x-request-id"] ?? "",
    );
    const statusCode = getTimeoutStatus(error as NodeJS.ErrnoException, request);
    const errorCode = statusCode === 504 ? "GATEWAY_TIMEOUT" : "BAD_GATEWAY";

    logger.error(
        {
            requestId,
            method: request.method,
            path: request.originalUrl,
            errorCode,
        },
        "API Gateway upstream request failed",
    );

    if (!(response instanceof ServerResponse)) {
        if (response.destroyed || !response.writable) return;
        const body = JSON.stringify({
            success: false,
            message: statusCode === 504 ? "Upstream service timed out" : "Upstream service is unavailable",
            errorCode,
            data: null,
        });
        response.end([
            `HTTP/1.1 ${statusCode} ${statusCode === 504 ? "Gateway Timeout" : "Bad Gateway"}`,
            "Content-Type: application/json; charset=utf-8",
            "Connection: close",
            `Content-Length: ${Buffer.byteLength(body)}`,
            "",
            body,
        ].join("\r\n"));
        return;
    }
    if (response.headersSent) return;
    sendError(response, statusCode, errorCode,
        statusCode === 504 ? "Upstream service timed out" : "Upstream service is unavailable");
}

async function loadServiceProxies() {
    const { createProxyMiddleware } = await import("http-proxy-middleware");
    const createServiceProxy = (service: GatewayService) =>
        createProxyMiddleware<Request, Response>({
            target: serviceUrls[service],
            changeOrigin: true,
            proxyTimeout: env.INTERNAL_HTTP_TIMEOUT_MS,
            // HPM's `timeout` destroys the inbound client socket instead of returning a gateway error.
            timeout: 0,
            ejectPlugins: true,
            plugins: [
                (proxyServer) => {
                    proxyServer.on("proxyReq", (proxyRequest, request, response) => {
                        proxyRequest.on("timeout", () => timedOutRequests.add(request));
                        proxyRequest.removeHeader("x-internal-api-key");
                        proxyRequest.setHeader("x-internal-api-key", env.INTERNAL_API_KEY);
                        proxyRequest.setHeader("x-request-id", String(response.locals.requestId));
                        proxyRequest.removeHeader("x-user-id");
                        proxyRequest.removeHeader("x-user-role");
                        proxyRequest.removeHeader("authorization");

                        const userContext = response.locals.userContext as
                            | { userId: string; role: string }
                            | undefined;
                        if (userContext) {
                            proxyRequest.setHeader("x-user-id", userContext.userId);
                            proxyRequest.setHeader("x-user-role", userContext.role);
                        }

                        if (typeof request.headers.cookie === "string") {
                            proxyRequest.setHeader("cookie", request.headers.cookie);
                        }
                        if (typeof request.headers.origin === "string") {
                            proxyRequest.setHeader("origin", request.headers.origin);
                        }
                        if (typeof request.headers["idempotency-key"] === "string") {
                            proxyRequest.setHeader("idempotency-key", request.headers["idempotency-key"]);
                        }
                    });
                    proxyServer.on("error", writeProxyError);
                    proxyServer.on("econnreset", writeProxyError);
                },
            ],
            pathRewrite: (_path, request, response) => {
                const route = response?.locals.gatewayRoute as GatewayRoute | undefined;
                if (!route) return _path;
                return rewriteUpstreamPath(route, request.originalUrl);
            },
        });

    return {
        auth: createServiceProxy("auth"),
        user: createServiceProxy("user"),
        product: createServiceProxy("product"),
        order: createServiceProxy("order"),
        payment: createServiceProxy("payment"),
        promotion: createServiceProxy("promotion"),
    };
}

export const rejectInternalNamespace: RequestHandler = (_request, response) => {
    sendError(response, 404, "NOT_FOUND", "Route not found");
};

export function createApiProxyHandler(): RequestHandler {
    const proxies = loadServiceProxies();

    return async (request, response, next) => {
        const route = resolveGatewayRoute(request.method, request.path);
        if (request.method === "OPTIONS") {
            if (!isAllowedPreflightPath(request.path)) return next();
            response.status(204).end();
            return;
        }
        if (!route) return next();

        const isAuthenticated = await authenticateApiRequest(
            request,
            response,
            getNamespace(request),
            route.isPublic,
        );
        if (!isAuthenticated) return;

        response.locals.gatewayRoute = route;
        request.headers["x-request-id"] = String(response.locals.requestId);
        const serviceProxies = await proxies;
        return serviceProxies[route.service](request, response, (error?: unknown) => {
            if (response.headersSent || response.writableEnded) return;
            next(error);
        });
    };
}
