import { AppError } from "@fruit-management/shared";
import { OAuth2Client } from "google-auth-library";
import { env } from "../config/env";

export interface GoogleIdentity {
    sub: string;
    email: string;
    name?: string;
}

let oauthClient: OAuth2Client | null = null;

function getOAuthClient(clientId: string): OAuth2Client {
    if (!oauthClient) {
        oauthClient = new OAuth2Client(clientId);
    }
    return oauthClient;
}

export async function verifyGoogleIdToken(idToken: string): Promise<GoogleIdentity> {
    if (!env.GOOGLE_CLIENT_ID) {
        throw new AppError(503, "SERVICE_UNAVAILABLE", "Google OAuth is not configured");
    }

    try {
        const ticket = await getOAuthClient(env.GOOGLE_CLIENT_ID).verifyIdToken({
            idToken,
            audience: env.GOOGLE_CLIENT_ID,
        });
        const payload = ticket.getPayload();

        if (!payload?.sub || !payload.email || payload.email_verified !== true) {
            throw new AppError(401, "GOOGLE_AUTH_FAILED", "Invalid Google token");
        }

        return {
            sub: payload.sub,
            email: payload.email.toLowerCase(),
            name: payload.name,
        };
    } catch (error) {
        if (error instanceof AppError) {
            throw error;
        }
        throw new AppError(401, "GOOGLE_AUTH_FAILED", "Invalid Google token");
    }
}
