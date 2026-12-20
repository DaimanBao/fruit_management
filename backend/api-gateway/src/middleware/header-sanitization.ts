import type { RequestHandler } from "express";

const untrustedIdentityHeaders = [
    "x-internal-api-key",
    "x-user-id",
    "x-user-role",
] as const;

export const sanitizeClientHeaders: RequestHandler = (request, _response, next) => {
    for (const headerName of untrustedIdentityHeaders) {
        delete request.headers[headerName];
    }
    next();
};
