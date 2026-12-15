const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const { createServer } = require("node:http");
const { after, before, test } = require("node:test");

const jwtSecret = "gateway-integration-test-secret-at-least-32";
const internalApiKey = randomUUID();
const upstreamRequests = [];
let upstreamMode = "normal";
let upstreamServer;
let app;

Object.assign(process.env, {
    NODE_ENV: "test",
    PORT: "3000",
    CORS_ORIGIN: "http://localhost:4200,http://localhost:8080,http://localhost:3000",
    LOG_LEVEL: "silent",
    INTERNAL_API_KEY: internalApiKey,
    INTERNAL_HTTP_TIMEOUT_MS: "250",
    JWT_ACCESS_SECRET: jwtSecret,
    JWT_ISSUER: "fruit-management-auth",
    JWT_AUDIENCE: "fruit-management-api",
});

async function listen(context, server) {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    context.after(() => new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
    }));
    return `http://127.0.0.1:${server.address().port}`;
}

before(async () => {
    upstreamServer = createUpstreamServer();
    upstreamServer.listen(0, "127.0.0.1");
    await once(upstreamServer, "listening");
    const upstreamUrl = `http://127.0.0.1:${upstreamServer.address().port}`;
    for (const service of ["AUTH", "USER", "PRODUCT", "ORDER", "PAYMENT", "PROMOTION"]) {
        process.env[`${service}_SERVICE_URL`] = upstreamUrl;
    }
    app = require("../dist/app").default;
});

after(() => new Promise((resolve) => {
    if (!upstreamServer) return resolve();
    upstreamServer.close(resolve);
    upstreamServer.closeAllConnections();
}));

async function createAccessToken({ userId = randomUUID(), role, sessionType, expired = false }) {
    const { SignJWT } = await import("jose");
    const now = Math.floor(Date.now() / 1000);
    return new SignJWT({ userId, role, sessionType })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuer(process.env.JWT_ISSUER)
        .setAudience(process.env.JWT_AUDIENCE)
        .setSubject(randomUUID())
        .setIssuedAt(now)
        .setExpirationTime(expired ? now - 1 : now + 300)
        .sign(new TextEncoder().encode(jwtSecret));
}

function createUpstreamServer() {
    return createServer((request, response) => {
        const chunks = [];
        request.on("data", (chunk) => chunks.push(chunk));
        request.on("end", () => {
            upstreamRequests.push({
                method: request.method,
                path: request.url,
                headers: request.headers,
                body: Buffer.concat(chunks).toString(),
            });

            if (upstreamMode === "reset") {
                request.socket.destroy();
                return;
            }
            if (upstreamMode === "timeout") {
                setTimeout(() => response.end("late upstream reply"), 1500);
                return;
            }

            response.setHeader("Content-Type", "application/json");
            response.setHeader("Cache-Control", "no-store");
            response.setHeader(
                "Set-Cookie",
                "client_refresh_token=rotated; Path=/api/client/auth; HttpOnly; SameSite=Lax",
            );
            response.end(JSON.stringify({
                method: request.method,
                path: request.url,
                headers: request.headers,
                body: Buffer.concat(chunks).toString(),
            }));
        });
    });
}

test("proxies public and protected routes with verified context and preserves auth headers and cookies", async (context) => {
    const gatewayUrl = await listen(context, app.listen(0, "127.0.0.1"));

    upstreamRequests.length = 0;
    const suppliedRequestId = randomUUID();
    const origin = "http://localhost:4200";
    const authResponse = await fetch(`${gatewayUrl}/api/client/auth/login`, {
        method: "POST",
        headers: {
            "content-type": "application/json",
            cookie: "client_refresh_token=existing",
            origin,
            "x-request-id": suppliedRequestId,
            "x-internal-api-key": "forged-key",
            "x-user-id": randomUUID(),
            "x-user-role": "ADMIN",
        },
        body: JSON.stringify({ username: "customer", password: "example" }),
    });
    const authData = await authResponse.json();
    const authRequest = upstreamRequests.at(-1);
    assert.equal(authResponse.status, 200);
    assert.equal(authData.path, "/internal/client/auth/login");
    assert.equal(authRequest.headers.cookie, "client_refresh_token=existing");
    assert.equal(authRequest.headers.origin, origin);
    assert.equal(authRequest.headers["x-internal-api-key"], internalApiKey);
    assert.equal(authRequest.headers["x-user-id"], undefined);
    assert.equal(authRequest.headers["x-user-role"], undefined);
    assert.equal(authRequest.headers.authorization, undefined);
    assert.notEqual(authRequest.headers["x-request-id"], suppliedRequestId);
    assert.equal(authResponse.headers.get("access-control-allow-credentials"), "true");
    assert.equal(authResponse.headers.get("access-control-allow-origin"), origin);
    assert.equal(authResponse.headers.get("cache-control"), "no-store");
    assert.ok(authResponse.headers.get("set-cookie").includes("client_refresh_token=rotated"));

    const userId = randomUUID();
    const customerToken = await createAccessToken({ userId, role: "CUSTOMER", sessionType: "CLIENT" });
    const protectedResponse = await fetch(`${gatewayUrl}/api/client/users/me`, {
        headers: {
            authorization: `Bearer ${customerToken}`,
            "x-user-id": randomUUID(),
            "x-user-role": "ADMIN",
            "x-internal-api-key": "forged-key",
        },
    });
    const protectedData = await protectedResponse.json();
    const protectedRequest = upstreamRequests.at(-1);
    assert.equal(protectedResponse.status, 200);
    assert.equal(protectedData.path, "/internal/client/users/me");
    assert.equal(protectedRequest.headers["x-user-id"], userId);
    assert.equal(protectedRequest.headers["x-user-role"], "CUSTOMER");
    assert.equal(protectedRequest.headers["x-internal-api-key"], internalApiKey);
    assert.equal(protectedRequest.headers.authorization, undefined);

    const idempotencyKey = "checkout-demo-key-1";
    const checkoutResponse = await fetch(`${gatewayUrl}/api/client/orders/checkout`, {
        method: "POST",
        headers: {
            authorization: `Bearer ${customerToken}`,
            "content-type": "application/json",
            "idempotency-key": idempotencyKey,
        },
        body: JSON.stringify({}),
    });
    const checkoutRequest = upstreamRequests.at(-1);
    assert.equal(checkoutResponse.status, 200);
    assert.equal(checkoutRequest.headers["idempotency-key"], idempotencyKey);

    const preflightResponse = await fetch(`${gatewayUrl}/api/client/orders/checkout`, {
        method: "OPTIONS",
        headers: {
            origin: "http://localhost:8080",
            "access-control-request-method": "POST",
            "access-control-request-headers": "authorization,content-type,idempotency-key",
        },
    });
    assert.equal(preflightResponse.status, 204);
    assert.equal(preflightResponse.headers.get("access-control-allow-origin"), "http://localhost:8080");
    assert.match(preflightResponse.headers.get("access-control-allow-headers"), /idempotency-key/i);

    const categoryResponse = await fetch(`${gatewayUrl}/api/client/categories`);
    const categoryData = await categoryResponse.json();
    assert.equal(categoryResponse.status, 200);
    assert.equal(categoryData.path, "/internal/client/products/categories");
});

test("rejects invalid JWTs, enforces namespace and role, blocks internal paths, and denies unlisted routes", async (context) => {
    const gatewayUrl = await listen(context, app.listen(0, "127.0.0.1"));

    async function request(url, token) {
        return fetch(`${gatewayUrl}${url}`, token ? { headers: { authorization: `Bearer ${token}` } } : {});
    }
    const protectedPath = "/api/client/users/me";
    const missing = await request(protectedPath);
    assert.equal(missing.status, 401);
    assert.deepEqual(await missing.json(), {
        success: false,
        message: "Access token is required",
        errorCode: "UNAUTHORIZED",
        data: null,
    });

    const invalid = await request("/api/client/products", "not-a-jwt");
    assert.equal(invalid.status, 401);
    const invalidPublic = await request("/api/client/products", "not-a-jwt");
    assert.equal(invalidPublic.status, 401);

    const expiredToken = await createAccessToken({
        role: "CUSTOMER",
        sessionType: "CLIENT",
        expired: true,
    });
    assert.equal((await request(protectedPath, expiredToken)).status, 401);

    const wrongSessionToken = await createAccessToken({ role: "STAFF", sessionType: "MANAGEMENT" });
    assert.equal((await request(protectedPath, wrongSessionToken)).status, 401);

    const wrongRoleToken = await createAccessToken({ role: "ADMIN", sessionType: "CLIENT" });
    const forbidden = await request(protectedPath, wrongRoleToken);
    assert.equal(forbidden.status, 403);
    assert.deepEqual(await forbidden.json(), {
        success: false,
        message: "Access token role is not permitted",
        errorCode: "FORBIDDEN",
        data: null,
    });

    for (const path of [
        "/internal/service/orders/123",
        "/internal/client/products",
        "/api/client/units",
        "/api/client/origins",
        "/api/client/auth/login/verify",
        "/api/client/unknown",
    ]) {
        const response = await request(path);
        assert.equal(response.status, 404, path);
        assert.equal((await response.json()).errorCode, "NOT_FOUND");
    }
});

test("forwards management identity and streams multipart avatar bodies unchanged", async (context) => {
    const gatewayUrl = await listen(context, app.listen(0, "127.0.0.1"));
    const staffToken = await createAccessToken({ role: "STAFF", sessionType: "MANAGEMENT" });
    const managementResponse = await fetch(`${gatewayUrl}/api/management/orders`, {
        headers: { authorization: `Bearer ${staffToken}` },
    });
    const managementData = await managementResponse.json();
    const managementRequest = upstreamRequests.at(-1);
    assert.equal(managementResponse.status, 200);
    assert.equal(managementData.path, "/internal/management/orders");
    assert.equal(managementRequest.headers["x-user-role"], "STAFF");

    const boundary = "gateway-test-boundary";
    const multipartBody = `--${boundary}\r\nContent-Disposition: form-data; name="avatar"; filename="avatar.png"\r\nContent-Type: image/png\r\n\r\nimage-bytes\r\n--${boundary}--\r\n`;
    const avatarResponse = await fetch(`${gatewayUrl}/api/client/users/me/avatar`, {
        method: "PUT",
        headers: {
            authorization: `Bearer ${await createAccessToken({
                role: "CUSTOMER",
                sessionType: "CLIENT",
            })}`,
            "content-type": `multipart/form-data; boundary=${boundary}`,
        },
        body: multipartBody,
    });
    const avatarData = await avatarResponse.json();
    const avatarRequest = upstreamRequests.at(-1);
    assert.equal(avatarResponse.status, 200);
    assert.equal(avatarData.path, "/internal/client/users/me/avatar");
    assert.equal(avatarRequest.body, multipartBody);
    assert.equal(avatarRequest.headers["content-type"], `multipart/form-data; boundary=${boundary}`);
});

test("returns standard 502 and 504 envelopes for failed upstream connections", async (context) => {
    const gatewayUrl = await listen(context, app.listen(0, "127.0.0.1"));
    upstreamMode = "reset";
    const failed = await fetch(`${gatewayUrl}/api/client/products`);
    assert.equal(failed.status, 502);
    assert.deepEqual(await failed.json(), {
        success: false,
        message: "Upstream service is unavailable",
        errorCode: "BAD_GATEWAY",
        data: null,
    });

    upstreamMode = "timeout";
    const timedOut = await fetch(`${gatewayUrl}/api/client/products`);
    assert.equal(timedOut.status, 504);
    assert.deepEqual(await timedOut.json(), {
        success: false,
        message: "Upstream service timed out",
        errorCode: "GATEWAY_TIMEOUT",
        data: null,
    });
    upstreamMode = "normal";
});
