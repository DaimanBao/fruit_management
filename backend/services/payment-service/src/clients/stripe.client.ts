import { AppError } from "@fruit-management/shared";
import { env } from "../config/env";

export interface StripeLineItem {
    name: string;
    description?: string;
    unitAmount: number;
    quantity: number;
}

export interface StripeCheckoutSessionResult {
    id: string;
    url: string;
    payment_status: string;
    payment_intent?: string | null;
}

function requireStripeSecretKey(): string {
    const key = env.STRIPE_SECRET_KEY;
    if (!key || key.includes("xxxxxxxx")) {
        throw new AppError(503, "STRIPE_NOT_CONFIGURED", "Stripe secret key is not configured");
    }
    return key;
}

export async function createStripeCheckoutSession(params: {
    orderId: string;
    currency: string;
    lineItems: StripeLineItem[];
    successUrl: string;
    cancelUrl: string;
}): Promise<StripeCheckoutSessionResult> {
    const secretKey = requireStripeSecretKey();
    const body = new URLSearchParams();
    body.set("mode", "payment");
    body.set("success_url", params.successUrl);
    body.set("cancel_url", params.cancelUrl);
    body.set("client_reference_id", params.orderId);
    body.set("metadata[orderId]", params.orderId);

    const currency = params.currency.toLowerCase();
    params.lineItems.forEach((item, index) => {
        body.set(`line_items[${index}][price_data][currency]`, currency);
        body.set(`line_items[${index}][price_data][product_data][name]`, item.name);
        if (item.description) {
            body.set(`line_items[${index}][price_data][product_data][description]`, item.description);
        }
        body.set(`line_items[${index}][price_data][unit_amount]`, String(Math.round(item.unitAmount)));
        body.set(`line_items[${index}][quantity]`, String(item.quantity));
    });

    const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${secretKey}`,
            "Content-Type": "application/x-www-form-urlencoded",
        },
        body: body.toString(),
    });

    const data = (await response.json()) as Partial<StripeCheckoutSessionResult> & { error?: { message?: string } };
    if (!response.ok || !data.id || !data.url) {
        throw new AppError(502, "STRIPE_ERROR", data.error?.message || "Failed to create Stripe checkout session");
    }

    return data as StripeCheckoutSessionResult;
}

export async function retrieveStripeCheckoutSession(sessionId: string): Promise<StripeCheckoutSessionResult> {
    const secretKey = requireStripeSecretKey();
    const response = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
        method: "GET",
        headers: {
            Authorization: `Bearer ${secretKey}`,
        },
    });

    const data = (await response.json()) as Partial<StripeCheckoutSessionResult> & { error?: { message?: string } };
    if (!response.ok || !data.id) {
        throw new AppError(502, "STRIPE_ERROR", data.error?.message || "Failed to retrieve Stripe checkout session");
    }

    return data as StripeCheckoutSessionResult;
}
