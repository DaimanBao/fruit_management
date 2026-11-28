const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const { get } = require("node:http");
const { test } = require("node:test");
const express = require("express");
const {
    AppError,
    createErrorHandler,
    createInternalClient,
    createRequestIdMiddleware,
    INTERNAL_API_KEY_HEADER,
    REQUEST_ID_HEADER,
    requireInternalApiKey,
} = require("@fruit-management/shared");

const key = randomUUID();
const uuidV4 = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

async function listen(context, app) {
    const server = app.listen(0, "127.0.0.1");
    context.after(async () => {
        await new Promise((resolve) => {
            server.close(resolve);
            server.closeAllConnections();
        });
    });
    await once(server, "listening");
    return `http://127.0.0.1:${server.address().port}`;
}

function getJson(url, headers) {
    return new Promise((resolve, reject) => {
        get(url, { headers }, async (response) => {
            try {
                response.setEncoding("utf8");
                let body = "";
                for await (const chunk of response) body += chunk;
                resolve({ status: response.statusCode, body: JSON.parse(body), headers: response.headers });
            } catch (error) {
                reject(error);
            }
        }).on("error", reject);
    });
}

function assertAppError(error, status, code) {
    assert.ok(error instanceof AppError);
    assert.equal(error.statusCode, status);
    assert.equal(error.errorCode, code);
    assert.equal(error.config, undefined);
    assert.ok(!error.message.includes(key));
    return true;
}

test("only authenticated requests may establish a trusted request ID", async (context) => {
    const app = express();
    const logs = [];
    const logger = {
        debug: (fields) => logs.push(fields),
        error: (fields) => logs.push(fields),
    };
    app.use(createRequestIdMiddleware(logger));
    app.use(requireInternalApiKey(key));
    app.get("/", (_request, response) => response.json({ requestId: response.locals.requestId }));
    app.get("/error", () => { throw new Error(key); });
    app.use(createErrorHandler(logger));

    const upstream = await listen(context, app);
    const trustedId = randomUUID();
    const trustedHeaders = { [INTERNAL_API_KEY_HEADER]: key, [REQUEST_ID_HEADER]: trustedId };
    const accepted = await getJson(upstream, trustedHeaders);
    assert.equal(accepted.status, 200);
    assert.equal(accepted.body.requestId, trustedId);
    assert.equal(accepted.headers[REQUEST_ID_HEADER], trustedId);

    for (const value of [undefined, "incorrect", `${key}, invalid`, [key, key], `${key} suffix`]) {
        const headers = { [REQUEST_ID_HEADER]: trustedId };
        if (value !== undefined) headers[INTERNAL_API_KEY_HEADER] = value;
        const response = await getJson(upstream, headers);
        assert.equal(response.status, 401);
        assert.deepEqual(response.body, {
            success: false,
            message: "Internal authentication failed",
            errorCode: "INVALID_INTERNAL_API_KEY",
            data: null,
        });
        assert.match(response.headers[REQUEST_ID_HEADER], uuidV4);
        assert.notEqual(response.headers[REQUEST_ID_HEADER], trustedId);
    }

    for (const value of [undefined, "malformed", [trustedId, trustedId]]) {
        const headers = { [INTERNAL_API_KEY_HEADER]: key };
        if (value !== undefined) headers[REQUEST_ID_HEADER] = value;
        const response = await getJson(upstream, headers);
        assert.match(response.body.requestId, uuidV4);
        assert.notEqual(response.body.requestId, trustedId);
    }

    const failure = await getJson(`${upstream}/error`, trustedHeaders);
    assert.equal(failure.status, 500);
    assert.equal(failure.body.errorCode, "INTERNAL_SERVER_ERROR");
    assert.ok(logs.some((entry) => entry.statusCode === 500 && entry.requestId === trustedId));
    assert.ok(!JSON.stringify([failure, logs]).includes(key));
});

test("the Axios client pins its upstream and propagates request-local IDs", async (context) => {
    const unintended = express();
    let unintendedRequests = 0;
    unintended.use((_request, response) => { unintendedRequests++; response.end(); });
    const unintendedUrl = await listen(context, unintended);

    const app = express();
    app.use(createRequestIdMiddleware({ debug() {} }));
    app.use(requireInternalApiKey(key));
    app.get("/internal/echo", (request, response) => {
        response.json({ requestId: response.locals.requestId, marker: request.query.marker });
    });
    app.get("/internal/redirect", (_request, response) => response.redirect(unintendedUrl));
    const baseURL = `${await listen(context, app)}/internal`;
    const client = createInternalClient({ baseURL, internalApiKey: key });
    assert.equal(client.defaults.timeout, 5000);

    const relay = express();
    relay.use(createRequestIdMiddleware({ debug() {} }));
    relay.use(requireInternalApiKey(key));
    relay.get("/relay", async (request, response) => {
        const result = await client.get("/echo", {
            headers: { [REQUEST_ID_HEADER]: response.locals.requestId },
            params: { marker: request.query.marker },
        });
        response.json(result.data);
    });
    const relayClient = createInternalClient({ baseURL: await listen(context, relay), internalApiKey: key });
    const ids = Array.from({ length: 8 }, () => randomUUID());
    const results = await Promise.all(ids.map((id, index) => relayClient.get("/relay", {
        headers: { [REQUEST_ID_HEADER]: id, "X-Internal-API-Key": "caller-value" },
        params: { marker: index },
    })));
    assert.deepEqual(results.map(({ data }) => data), ids.map((id, index) => ({
        requestId: id, marker: String(index),
    })));
    assert.match((await client.get("/echo")).data.requestId, uuidV4);

    await assert.rejects(client.get(unintendedUrl));
    await assert.rejects(client.get(unintendedUrl.replace(/^http:/, "")));
    await assert.rejects(client.get("/echo", { baseURL: unintendedUrl }));
    await assert.rejects(client.get("/redirect", { maxRedirects: 4, validateStatus: (status) => status < 300 }),
        (error) => assertAppError(error, 502, "BAD_GATEWAY"));
    await client.get("/echo", { proxy: { host: "127.0.0.1", port: Number(new URL(unintendedUrl).port) } });
    assert.equal(unintendedRequests, 0);
});

test("the Axios client maps a single upstream attempt to a safe failure", async (context) => {
    const app = express();
    let slowRequests = 0;
    app.get("/slow", (_request, response) => {
        slowRequests++;
        const timer = setTimeout(() => response.end(), 400);
        response.once("close", () => clearTimeout(timer));
    });
    app.get("/conflict", (_request, response) => response.status(409).json({ message: key }));
    app.get("/unexpected", (_request, response) => response.status(500).json({ message: key }));
    const baseURL = await listen(context, app);
    const client = createInternalClient({ baseURL, internalApiKey: key, timeout: 80 });
    assert.equal(client.defaults.timeout, 80);
    await assert.rejects(client.get("/conflict"), (error) => assertAppError(error, 409, "UPSTREAM_HTTP_ERROR"));
    await assert.rejects(client.get("/unexpected"), (error) => assertAppError(error, 502, "BAD_GATEWAY"));
    await assert.rejects(client.get("/slow"), (error) => assertAppError(error, 504, "GATEWAY_TIMEOUT"));
    assert.equal(slowRequests, 1);
    await assert.rejects(client.get("/slow", { timeout: 0 }), /Invalid internal HTTP request timeout/);
    await assert.rejects(client.get("/slow", { signal: AbortSignal.abort() }), (error) => {
        assert.equal(error.code, "ERR_CANCELED");
        assert.equal(error.config, undefined);
        return true;
    });
    assert.equal(slowRequests, 1);

    const offline = createInternalClient({ baseURL: "http://127.0.0.1:1", internalApiKey: key });
    await assert.rejects(offline.get("/"), (error) => assertAppError(error, 503, "SERVICE_UNAVAILABLE"));
});
