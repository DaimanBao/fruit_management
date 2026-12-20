const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");

const databaseName = "fruit_user_phase0311_test";
const servicePath = "/internal/service/users";
const profilePath = "/internal/client/users/me";
const managementPath = "/internal/management/users";
const avatarPath = profilePath + "/avatar";
const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNQqjABAAGOAM/zC4/uAAAAAElFTkSuQmCC",
    "base64",
);

async function startUserFixture(t, credentials) {
    const url = new URL(process.env.USER_TEST_DATABASE_URL);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.pathname, "/" + databaseName);
    assert.notEqual(url.port, "", "Use a dedicated local PostgreSQL instance with an explicit port");
    assert.notEqual(url.port, "5432", "Use a non-default port for the dedicated test database");
    assert.equal(url.search, "");
    assert.equal(url.hash, "");
    const internalApiKey = randomUUID();
    Object.assign(process.env, {
        NODE_ENV: "test",
        LOG_LEVEL: "silent",
        DATABASE_URL: url.href,
        INTERNAL_API_KEY: internalApiKey,
        ...credentials,
    });
    const prisma = require("../dist/config/prisma").default;
    t.after(() => prisma.$disconnect());
    const [connected] = await prisma.$queryRaw`SELECT current_database() AS name`;
    assert.equal(connected.name, databaseName);

    const app = require("../dist/app").default;
    const server = await new Promise((resolve, reject) => {
        const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
        listening.once("error", reject);
    });
    t.after(() => new Promise((resolve) => server.close(resolve)));

    async function call(path, { method = "GET", userId, role = "CUSTOMER", body, auth = true, headers } = {}) {
        const requestHeaders = new Headers(headers);
        if (auth) requestHeaders.set("x-internal-api-key", internalApiKey);
        if (userId) {
            requestHeaders.set("x-user-id", userId);
            requestHeaders.set("x-user-role", role);
        }
        if (body !== undefined && !(body instanceof FormData)) requestHeaders.set("content-type", "application/json");
        const response = await fetch("http://127.0.0.1:" + server.address().port + path, {
            method,
            headers: requestHeaders,
            body: body instanceof FormData ? body : JSON.stringify(body),
            signal: AbortSignal.timeout(35_000),
        });
        return { status: response.status, headers: response.headers, body: await response.json() };
    }

    async function create(displayName = "Test customer", phone = "+84912345678") {
        const id = randomUUID();
        const result = await call(servicePath, { method: "POST", body: { id, displayName, phone } });
        assert.equal(result.status, 201);
        return result.body.data;
    }

    return { call, create, prisma };
}

function avatarForm(file = png, field = "avatar", type = "image/png") {
    const form = new FormData();
    form.append(field, new Blob([file], { type }), "avatar.png");
    return form;
}

function assertError(response, status, errorCode) {
    assert.equal(response.status, status);
    assert.deepEqual(Object.keys(response.body).sort(), ["data", "errorCode", "message", "success"]);
    assert.equal(response.body.success, false);
    assert.equal(response.body.data, null);
    assert.equal(response.body.errorCode, errorCode);
}

module.exports = {
    assertError, avatarForm, avatarPath, managementPath, png, profilePath, servicePath, startUserFixture,
};
