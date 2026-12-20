const assert = require("node:assert/strict");
const { execFile } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const { createServer } = require("node:http");
const { test } = require("node:test");
const { promisify } = require("node:util");

const names = ["auth", "user", "product", "order", "payment", "promotion"];
const expected = Object.fromEntries(names.map((name) => [name, "ok"]));
const runNode = promisify(execFile);

function fixtureEnvironment() {
    const env = {
        ...process.env,
        PORT: "3000",
        CORS_ORIGIN: "http://localhost:4200",
        LOG_LEVEL: "silent",
        INTERNAL_API_KEY: randomUUID(),
        INTERNAL_HTTP_TIMEOUT_MS: "5000",
        JWT_ACCESS_SECRET: "service-health-test-secret-at-least-32",
    };
    for (const name of names) env[`${name.toUpperCase()}_SERVICE_URL`] = "http://127.0.0.1:1";
    return env;
}

async function listen(context, server) {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    context.after(() => new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
    }));
    return `http://127.0.0.1:${server.address().port}`;
}

test("development health aggregates all upstreams, forwards the request ID and checks every request", async (context) => {
    const key = randomUUID();
    const calls = [];
    const modes = {};
    let arrivals = [];
    Object.assign(process.env, fixtureEnvironment(), { NODE_ENV: "development", INTERNAL_API_KEY: key });

    await Promise.all(names.map(async (name) => {
        const service = `${name[0].toUpperCase()}${name.slice(1)} Service`;
        const server = createServer((request, response) => {
            calls.push({ name, id: request.headers["x-request-id"], hasKey: request.headers["x-internal-api-key"] === key });
            const reply = () => {
                response.setHeader("Content-Type", "application/json");
                response.end(JSON.stringify({ status: "ok", service }));
            };
            switch (modes[name]) {
                case "wait-for-all":
                    arrivals.push(reply);
                    if (arrivals.length === names.length) {
                        for (const release of arrivals) release();
                    }
                    return;
                case "unavailable":
                    response.writeHead(503).end("private diagnostic");
                    return;
                case "malformed":
                    response.writeHead(200).end('{"status":"ok"}');
                    return;
                case "timeout": {
                    response.writeHead(200, { "Content-Type": "application/json" });
                    const timer = setInterval(() => response.write(" "), 150);
                    response.on("close", () => clearInterval(timer));
                    return;
                }
                default:
                    reply();
            }
        });
        process.env[`${name.toUpperCase()}_SERVICE_URL`] = await listen(context, server);
    }));

    const gateway = await listen(context, createServer(require("../dist/app").default));
    async function verify(statusCode, status, unavailable = []) {
        calls.length = 0;
        const suppliedId = randomUUID();
        const response = await fetch(`${gateway}/health/services`, { headers: { "x-request-id": suppliedId } });
        const requestId = response.headers.get("x-request-id");
        assert.notEqual(requestId, suppliedId);
        assert.equal(response.status, statusCode);
        assert.equal(response.headers.get("cache-control"), "no-store");
        assert.deepEqual(await response.json(), {
            status,
            services: { ...expected, ...Object.fromEntries(unavailable.map((name) => [name, "unavailable"])) },
        });
        assert.deepEqual(calls.map(({ name }) => name).sort(), [...names].sort());
        assert.ok(calls.every(({ id, hasKey }) => id === requestId && hasKey));
    }

    for (const name of names) modes[name] = "wait-for-all";
    await verify(200, "ok");
    arrivals = [];
    for (const name of names) delete modes[name];
    modes.product = "unavailable";
    await verify(503, "degraded", ["product"]);
    modes.payment = "malformed";
    modes.promotion = "timeout";
    const start = performance.now();
    await verify(503, "degraded", ["product", "payment", "promotion"]);
    assert.ok(performance.now() - start < 3500);
});

test("the aggregate returns a standard 404 unless development is explicit", async () => {
    const program = `
        const app = require(process.argv[1]).default;
        const server = app.listen(0, "127.0.0.1", async () => {
            try {
                const base = "http://127.0.0.1:" + server.address().port;
                const response = await fetch(base + "/health/services");
                const body = await response.json();
                console.log(JSON.stringify({ status: response.status, body }));
            } finally {
                server.close();
                server.closeAllConnections();
            }
        });
    `;
    const processEnv = fixtureEnvironment();

    for (const environment of ["test", "production", undefined]) {
        if (environment === undefined) delete processEnv.NODE_ENV;
        else processEnv.NODE_ENV = environment;
        const { stdout } = await runNode(
            process.execPath, ["-e", program, require.resolve("../dist/app")],
            { cwd: __dirname, env: processEnv, timeout: 5000 },
        );
        assert.deepEqual(JSON.parse(stdout), {
            status: 404,
            body: { success: false, message: "Route not found", errorCode: "NOT_FOUND", data: null },
        });
    }
});

test("malformed URLs fail startup without exposing the input", async () => {
    const processEnv = { ...fixtureEnvironment(), NODE_ENV: "test" };

    for (const variable of ["AUTH_SERVICE_URL", "CORS_ORIGIN"]) {
        const privateInput = "malformed fixture-private-url";
        await assert.rejects(runNode(
            process.execPath, [require.resolve("../dist/server")], {
                cwd: __dirname,
                env: { ...processEnv, [variable]: privateInput },
                timeout: 5000,
            },
        ), (error) => {
            assert.equal(error.code, 1);
            assert.match(error.stderr, new RegExp(`Invalid environment configuration: ${variable}`));
            assert.ok(!(error.stdout + error.stderr).includes(privateInput));
            return true;
        });
    }
});
