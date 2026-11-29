import type { RequestHandler, Response } from "express";
import { z } from "zod";
import { AppError } from "./app-error";
import { internalAuthentication } from "./internal-auth";

export const USER_ID_HEADER = "x-user-id";
export const USER_ROLE_HEADER = "x-user-role";

const roleSchema = z.enum(["CUSTOMER", "STAFF", "ADMIN"]);
const userContextSchema = z.object({
    userId: z.uuid().transform((id) => id.toLowerCase()),
    role: roleSchema,
});

export type UserRole = z.infer<typeof roleSchema>;
export type TrustedUserContext = Readonly<z.output<typeof userContextSchema>>;

declare global {
    namespace Express {
        interface Locals {
            userContext?: TrustedUserContext;
        }
    }
}

function invalidUserContext(): AppError {
    return new AppError(401, "INVALID_USER_CONTEXT", "Trusted user context is required");
}

export function requireUserContext(...allowedRoles: UserRole[]): RequestHandler {
    return (request, response, next) => {
        const ids = request.headersDistinct[USER_ID_HEADER];
        const roles = request.headersDistinct[USER_ROLE_HEADER];
        if (!response.locals[internalAuthentication] || ids?.length !== 1 || roles?.length !== 1) {
            next(invalidUserContext());
            return;
        }

        const result = userContextSchema.safeParse({ userId: ids[0], role: roles[0] });
        if (!result.success) {
            next(invalidUserContext());
            return;
        }

        if (allowedRoles.length > 0 && !allowedRoles.includes(result.data.role)) {
            next(new AppError(403, "FORBIDDEN", "User role is not permitted"));
            return;
        }

        response.locals.userContext = result.data;
        next();
    };
}

export function getTrustedUserContext(response: Response): TrustedUserContext {
    const user = response.locals.userContext;
    if (!user || !response.locals[internalAuthentication]) {
        throw invalidUserContext();
    }
    return user;
}
