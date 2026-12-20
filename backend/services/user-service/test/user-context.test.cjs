const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { request } = require("node:http");
const { test } = require("node:test");
const express = require("express");
const {
    createErrorHandler, createLogger, createRequestIdMiddleware, requireInternalApiKey,
    requireUserContext, getTrustedUserContext,
} = require("@fruit-management/shared");

const key = "user-context-test-key";

async function startFixture(t) {
    const app = express();
    const logger = createLogger({ service: "user-context-test", environment: "test", level: "silent" });
    app.use(createRequestIdMiddleware(logger));
    app.get("/profile", requireInternalApiKey(key), requireUserContext("CUSTOMER"),
        async (_request, response) => {
            await new Promise((resolve) => setImmediate(resolve));
            response.json(getTrustedUserContext(response));
        });
    app.get("/misordered", requireUserContext("CUSTOMER"), requireInternalApiKey(key));
    app.use(createErrorHandler(logger));

    const server = await new Promise((resolve) => {
        const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
    });
    t.after(() => new Promise((resolve) => server.close(resolve)));

    return (headers, path = "/profile") => new Promise((resolve, reject) => {
        const call = request({ host: "127.0.0.1", port: server.address().port, path, headers }, (response) => {
            response.setEncoding("utf8");
            let body = "";
            response.on("data", (part) => { body += part; });
            response.on("end", () => resolve({ status: response.statusCode, body: JSON.parse(body), headers: response.headers }));
        });
        call.on("error", reject);
        call.end();
    });
}

test("trusted user context authenticates first, validates single identity headers, and isolates parallel requests", async (t) => {
    const call = await startFixture(t);
    const id = randomUUID();
    const requestId = randomUUID();
    const authenticated = { "x-internal-api-key": key, "x-request-id": requestId };
    const identity = { "x-user-id": id, "x-user-role": "CUSTOMER" };
    const valid = { ...authenticated, ...identity };

    const result = await call(valid);
    assert.equal(result.status, 200);
    assert.equal(result.headers["x-request-id"], requestId);
    assert.deepEqual(result.body, { userId: id, role: "CUSTOMER" });

    for (const headers of [identity, { ...valid, "x-internal-api-key": "incorrect" }]) {
        const result = await call(headers);
        assert.equal(result.status, 401);
        assert.equal(result.body.errorCode, "INVALID_INTERNAL_API_KEY");
    }

    for (const headers of [authenticated, { ...authenticated, "x-user-id": id },
        { ...authenticated, "x-user-role": "CUSTOMER" },
        { ...valid, "x-user-id": "invalid" }, { ...valid, "x-user-role": "OWNER" },
        { ...valid, "x-user-id": [id, id] }, { ...valid, "x-user-role": ["CUSTOMER", "CUSTOMER"] },
        { ...valid, "x-user-id": id + "," + id }, { ...valid, "x-user-role": "CUSTOMER,ADMIN" }]) {
        const result = await call(headers);
        assert.equal(result.status, 401);
        assert.equal(result.body.errorCode, "INVALID_USER_CONTEXT");
    }

    assert.equal((await call(valid, "/misordered")).body.errorCode, "INVALID_USER_CONTEXT");
    const forbidden = await call({ ...valid, "x-user-role": "STAFF" });
    assert.equal(forbidden.status, 403);
    assert.equal(forbidden.body.errorCode, "FORBIDDEN");

    const parallelIds = Array.from({ length: 12 }, () => randomUUID());
    const results = await Promise.all(parallelIds.map((userId) => call({ ...valid, "x-user-id": userId })));
    assert.deepEqual(results.map(({ body }) => body.userId), parallelIds);
});
