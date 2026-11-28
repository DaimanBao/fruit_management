const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const express = require("express");
const { createDatabaseHealthHandler, createLogger, createRequestIdMiddleware } = require("@fruit-management/shared");

test("database readiness bounds both HTTP waits and in-flight probes and recovers", async (context) => {
    const logger = createLogger({ service: "health-fixture", environment: "test", level: "silent" });
    const app = express();
    let attempts = 0;
    let complete;
    let nextProbe = () => new Promise((resolve) => { complete = resolve; });
    app.use(createRequestIdMiddleware(logger));
    app.get("/health", createDatabaseHealthHandler("Fixture Service", () => {
        attempts++;
        return nextProbe();
    }, logger));

    const server = app.listen(0, "127.0.0.1");
    context.after(() => new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
    }));
    await once(server, "listening");
    const url = `http://127.0.0.1:${server.address().port}/health`;
    async function verify(expectedStatus, status) {
        const response = await fetch(url, { signal: AbortSignal.timeout(4000) });
        assert.equal(response.status, expectedStatus);
        assert.ok(response.headers.get("x-request-id"));
        assert.deepEqual(await response.json(), { status, service: "Fixture Service" });
    }

    await Promise.all(Array.from({ length: 5 }, () => verify(503, "unavailable")));
    await verify(503, "unavailable");
    assert.equal(attempts, 1);
    nextProbe = async () => { throw new Error("private diagnostic"); };
    complete();
    await verify(503, "unavailable");
    assert.equal(attempts, 2);

    nextProbe = async () => 1;
    await verify(200, "ok");
    await verify(200, "ok");
    assert.equal(attempts, 4);
});
