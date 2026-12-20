import { sendError } from "@fruit-management/shared";
import type { Request, Response } from "express";
import { z } from "zod";
import { env } from "../config/env";
import type { ApiNamespace } from "../proxy/route-policy";

type GatewayRole = "CUSTOMER" | "STAFF" | "ADMIN";

const allowedRoles = {
    client: ["CUSTOMER"],
    management: ["STAFF", "ADMIN"],
} as const;

const expectedSessionType = {
    client: "CLIENT",
    management: "MANAGEMENT",
} as const;

const signingKey = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
const uuidSchema = z.uuid();
const joseModule = import("jose");

function isGatewayRole(role: string): role is GatewayRole {
    return role === "CUSTOMER" || role === "STAFF" || role === "ADMIN";
}

export async function authenticateApiRequest(
    request: Request,
    response: Response,
    namespace: ApiNamespace,
    isPublic: boolean,
): Promise<boolean> {
    const authorizationHeaders = request.headersDistinct.authorization ?? [];
    if (authorizationHeaders.length === 0) {
        if (isPublic) return true;
        sendError(response, 401, "UNAUTHORIZED", "Access token is required");
        return false;
    }
    if (authorizationHeaders.length !== 1) {
        sendError(response, 401, "UNAUTHORIZED", "Access token is invalid");
        return false;
    }

    const authorization = authorizationHeaders[0];
    const bearer = authorization.match(/^Bearer\s+([^\s]+)$/i);
    if (!bearer) {
        sendError(response, 401, "UNAUTHORIZED", "Access token is invalid");
        return false;
    }

    let payload;
    try {
        const { jwtVerify } = await joseModule;
        ({ payload } = await jwtVerify(bearer[1], signingKey, {
            algorithms: ["HS256"],
            issuer: env.JWT_ISSUER,
            audience: env.JWT_AUDIENCE,
        }));
    } catch {
        sendError(response, 401, "UNAUTHORIZED", "Access token is invalid");
        return false;
    }

    const userId = payload.userId;
    const role = payload.role;
    if (
        typeof payload.exp !== "number" ||
        payload.exp <= Math.floor(Date.now() / 1000) ||
        typeof payload.sub !== "string" ||
        typeof payload.sessionType !== "string" ||
        typeof userId !== "string" ||
        !uuidSchema.safeParse(userId).success ||
        typeof role !== "string"
    ) {
        sendError(response, 401, "UNAUTHORIZED", "Access token is invalid");
        return false;
    }
    if (payload.sessionType !== expectedSessionType[namespace]) {
        sendError(response, 401, "UNAUTHORIZED", "Access token is not valid for this session");
        return false;
    }
    if (!isGatewayRole(role) || !(allowedRoles[namespace] as readonly GatewayRole[]).includes(role)) {
        sendError(response, 403, "FORBIDDEN", "Access token role is not permitted");
        return false;
    }

    response.locals.userContext = { userId, role };
    return true;
}
