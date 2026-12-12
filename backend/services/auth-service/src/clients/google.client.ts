import { AppError } from "@fruit-management/shared";
import { z } from "zod";
import { env } from "../config/env";

const tokenInfoSchema = z.object({
    sub: z.string().min(1),
    aud: z.string().min(1),
    email: z.string().email(),
    email_verified: z.union([z.literal("true"), z.literal(true)]),
    name: z.string().optional(),
});

export interface GoogleIdentity {
    sub: string;
    email: string;
    name?: string;
}

export async function verifyGoogleIdToken(idToken: string): Promise<GoogleIdentity> {
    if (!env.GOOGLE_CLIENT_ID) {
        throw new AppError(503, "SERVICE_UNAVAILABLE", "Google OAuth is not configured");
    }

    let response: Response;
    try {
        response = await fetch(
            `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
            { signal: AbortSignal.timeout(5000) },
        );
    } catch {
        throw new AppError(502, "GOOGLE_AUTH_FAILED", "Could not verify Google token");
    }

    if (!response.ok) {
        throw new AppError(401, "GOOGLE_AUTH_FAILED", "Invalid Google token");
    }

    const parsed = tokenInfoSchema.safeParse(await response.json().catch(() => null));
    if (!parsed.success || parsed.data.aud !== env.GOOGLE_CLIENT_ID) {
        throw new AppError(401, "GOOGLE_AUTH_FAILED", "Invalid Google token");
    }

    return {
        sub: parsed.data.sub,
        email: parsed.data.email.toLowerCase(),
        name: parsed.data.name,
    };
}
