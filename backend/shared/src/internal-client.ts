import { randomUUID } from "node:crypto";
import { Agent as HttpAgent } from "node:http";
import { Agent as HttpsAgent } from "node:https";
import axios, { type AxiosInstance } from "axios";
import { AppError } from "./app-error";
import {
    DEFAULT_INTERNAL_HTTP_TIMEOUT_MS,
    internalApiKeySchema,
    internalHttpTimeoutSchema,
} from "./environment";
import { INTERNAL_API_KEY_HEADER } from "./internal-auth";
import { isRequestId, REQUEST_ID_HEADER } from "./request-id";

interface InternalClientOptions {
    baseURL: string;
    internalApiKey: string;
    timeout?: number;
}

const absoluteUrl = /^(?:[a-z][a-z\d+.-]*:|[/\\]{2})/i;

export function createInternalClient({
    baseURL,
    internalApiKey,
    timeout = DEFAULT_INTERNAL_HTTP_TIMEOUT_MS,
}: InternalClientOptions): AxiosInstance {
    const upstream = URL.parse(baseURL);
    if (!upstream || !["http:", "https:"].includes(upstream.protocol) ||
        upstream.username || upstream.password || upstream.search || upstream.hash) {
        throw new Error("Invalid internal HTTP base URL");
    }
    if (!internalApiKeySchema.safeParse(internalApiKey).success || !internalHttpTimeoutSchema.safeParse(timeout).success) {
        throw new Error("Invalid internal HTTP client configuration");
    }

    const httpAgent = new HttpAgent({ keepAlive: true });
    const httpsAgent = new HttpsAgent({ keepAlive: true });
    const client = axios.create({ baseURL: upstream.href, timeout, maxRedirects: 0, proxy: false });

    client.interceptors.request.use((request) => {
        const path = request.url?.trim();
        if (!path || absoluteUrl.test(path) || request.baseURL !== upstream.href) {
            throw new Error("Internal HTTP requests require a relative path on the configured upstream");
        }
        const target = URL.parse(axios.getUri({ baseURL: upstream.href, url: path }));
        if (!target || target.origin !== upstream.origin || target.username || target.password) {
            throw new Error("Invalid internal HTTP request destination");
        }
        if (!internalHttpTimeoutSchema.safeParse(request.timeout).success) {
            throw new Error("Invalid internal HTTP request timeout");
        }

        // Pin the destination and transport before attaching the shared credential.
        request.url = target.href;
        request.baseURL = undefined;
        request.allowAbsoluteUrls = true;
        request.adapter = "http";
        request.transport = undefined;
        request.socketPath = undefined;
        request.lookup = undefined;
        request.httpVersion = 1;
        request.httpAgent = httpAgent;
        request.httpsAgent = httpsAgent;
        request.proxy = false;
        request.maxRedirects = 0;
        request.headers.delete("host");
        request.headers.set(INTERNAL_API_KEY_HEADER, internalApiKey, true);

        const requestId = request.headers.get(REQUEST_ID_HEADER);
        request.headers.set(REQUEST_ID_HEADER, isRequestId(requestId) ? requestId : randomUUID(), true);
        return request;
    });

    client.interceptors.response.use(undefined, translateInternalHttpError);
    return client;
}

function translateInternalHttpError(error: unknown): never {
    if (!axios.isAxiosError(error)) {
        throw error;
    }

    const status = error.response?.status;
    if (status !== undefined) {
        if (status >= 400 && status < 500) {
            throw new AppError(status, "UPSTREAM_HTTP_ERROR", "Internal service rejected the request");
        }
        if (status === 503) {
            throw new AppError(503, "SERVICE_UNAVAILABLE", "Internal service is unavailable");
        }
        if (status !== 504) {
            throw new AppError(502, "BAD_GATEWAY", "Internal service returned an unexpected response");
        }
    }

    if (status === 504 || error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
        throw new AppError(504, "GATEWAY_TIMEOUT", "Internal service request timed out");
    }
    if (error.code === "ERR_CANCELED") {
        throw new axios.CanceledError("Internal HTTP request cancelled");
    }
    if (error.code === "ERR_BAD_RESPONSE") {
        throw new AppError(502, "BAD_GATEWAY", "Internal service returned an unexpected response");
    }
    if (error.request || error.code === "ERR_NETWORK") {
        throw new AppError(503, "SERVICE_UNAVAILABLE", "Internal service is unavailable");
    }

    // Axios errors can contain the injected credential in their request configuration.
    throw new Error("Unexpected internal HTTP client failure");
}
