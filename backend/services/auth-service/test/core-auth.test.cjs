const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { createServer } = require("node:http");
const { test } = require("node:test");
const { setTimeout: delay } = require("node:timers/promises");
const jwt = require("jsonwebtoken");

const origin = "http://localhost:4200";
const client = "/internal/client/auth";
const management = "/internal/management/auth";
const userPath = "/internal/service/users";
const password = "  My password  ";
const internalKey = crypto.randomUUID();
const jwtSecret = crypto.randomBytes(32).toString("base64url");
const otpSecret = crypto.randomBytes(32).toString("base64url");
const configured = process.env.AUTH_TEST_DATABASE_URL && process.env.USER_TEST_DATABASE_URL;
const cookieName = (path) => path === client ? "client_refresh_token" : "management_refresh_token";
const phone = () => "+1555" + String(crypto.randomInt(10_000_000)).padStart(7, "0");
const username = () => "user_" + crypto.randomBytes(6).toString("hex");
const beforeCooldown = () => new Date(Date.now() - 80_000);

function setAuthEnv() {
    Object.assign(process.env, {
        NODE_ENV: "production",
        LOG_LEVEL: "silent",
        INTERNAL_API_KEY: internalKey,
        JWT_ACCESS_SECRET: jwtSecret,
        OTP_HASH_SECRET: otpSecret,
        JWT_ACCESS_EXPIRES_IN: "15m",
        JWT_ISSUER: "fruit-management-auth",
        JWT_AUDIENCE: "fruit-management-api",
        REFRESH_TOKEN_EXPIRES_IN_DAYS: "7",
        TWILIO_ACCOUNT_SID: "",
        TWILIO_AUTH_TOKEN: "",
        TWILIO_PHONE_NUMBER: "",
        CORS_ORIGIN: origin,
    });
}

function assertError(result, status, code) {
    assert.equal(result.status, status, code);
    assert.equal(result.body.errorCode, code);
    assert.equal(result.body.success, false);
    assert.equal(result.body.data, null);
}

function rawCookie(result, path) {
    const header = result.headers.get("set-cookie");
    const name = cookieName(path);
    assert.ok(header?.startsWith(name + "="));
    return header.split(";", 1)[0].slice(name.length + 1);
}

function checkDatabaseUrl(value, database) {
    const url = new URL(value);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.pathname, "/" + database);
    assert.ok(url.port && url.port !== "5432");
    assert.equal(url.search, "");
    assert.equal(url.hash, "");
    return url.href;
}

async function listen(t, handler) {
    const server = await new Promise((resolve, reject) => {
        const listening = createServer(handler).listen(0, "127.0.0.1", () => resolve(listening));
        listening.once("error", reject);
    });
    t.after(() => new Promise((resolve) => server.close(resolve)));
    return "http://127.0.0.1:" + server.address().port;
}

async function request(base, path, {
    method = "POST", body, token, name = path.startsWith(management) ? cookieName(management) : cookieName(client),
    requestOrigin = origin, requestId, auth = true, forwardedFor, rawCookie,
} = {}) {
    const headers = new Headers();
    if (auth) headers.set("x-internal-api-key", internalKey);
    if (requestOrigin) headers.set("origin", requestOrigin);
    if (requestId) headers.set("x-request-id", requestId);
    if (token !== undefined) headers.set("cookie", name + "=" + token);
    if (rawCookie) headers.set("cookie", rawCookie);
    if (forwardedFor) headers.set("x-forwarded-for", forwardedFor);
    if (body !== undefined) headers.set("content-type", "application/json");
    const response = await fetch(base + path, {
        method, headers, body: JSON.stringify(body), signal: AbortSignal.timeout(12_000),
    });
    return { status: response.status, headers: response.headers, body: await response.json() };
}

test("Argon2id preserves password whitespace and Zod enforces the approved boundaries", async () => {
    const { hashPassword, verifyPassword } = require("../dist/services/password.service");
    const { credentialsBody, registrationBody } = require("../dist/validators/auth.validator");
    const hash = await hashPassword(password);
    assert.match(hash, /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    assert.equal(await verifyPassword(password, hash), true);
    assert.equal(await verifyPassword(password.trim(), hash), false);
    assert.equal(await verifyPassword(password), false);
    assert.equal(await verifyPassword(password, "$argon2id$invalid-stored-hash"), false);
    assert.notEqual(await hashPassword(password), hash);
    assert.deepEqual(credentialsBody.parse({ username: "  User_1 ", password }), { username: "user_1", password });
    for (const length of [8, 128]) assert.ok(credentialsBody.safeParse({ username: "abc", password: " ".repeat(length) }).success);
    for (const length of [7, 129]) assert.equal(credentialsBody.safeParse({ username: "abc", password: "a".repeat(length) }).success, false);
    for (const name of ["ab", "a".repeat(31), "invalid-user", "\u212A_3"]) {
        assert.equal(credentialsBody.safeParse({ username: name, password }).success, false);
    }
    assert.equal(registrationBody.safeParse({
        username: "abc", password, displayName: "Name", phone: phone(), challengeId: crypto.randomUUID(),
        otp: "000001", role: "ADMIN",
    }).success, false);
});

test("Auth and User HTTP integration with separate PostgreSQL databases and mocked SMS", {
    skip: !configured, timeout: 120_000,
}, async (t) => {
    setAuthEnv();
    const userDb = checkDatabaseUrl(process.env.USER_TEST_DATABASE_URL, "fruit_user_phase0311_test");
    const authDb = checkDatabaseUrl(process.env.AUTH_TEST_DATABASE_URL, "fruit_auth_phase0312_test");
    Object.assign(process.env, { DATABASE_URL: userDb, CLOUDINARY_CLOUD_NAME: "", CLOUDINARY_API_KEY: "", CLOUDINARY_API_SECRET: "" });
    const userApp = require("../../user-service/dist/app").default;
    const userPrisma = require("../../user-service/dist/config/prisma").default;
    const userCalls = [];
    let failUserCreate;
    const userBase = await listen(t, (req, res) => {
        if (req.url.startsWith(userPath)) userCalls.push({ method: req.method, requestId: req.headers["x-request-id"] });
        if (req.method === "POST" && req.url === userPath) {
            if (failUserCreate === "unavailable") {
                res.statusCode = 503;
                res.end();
                return;
            }
            if (failUserCreate === "disconnect") {
                req.socket.destroy();
                return;
            }
            if (failUserCreate === "timeout-before-commit") {
                setTimeout(() => res.end(), 850).unref();
                return;
            }
            if (failUserCreate === "timeout-after-commit") {
                const end = res.end.bind(res);
                res.end = (...args) => {
                    setTimeout(() => end(...args), 850).unref();
                    return res;
                };
            }
        }
        userApp(req, res);
    });

    Object.assign(process.env, { DATABASE_URL: authDb, USER_SERVICE_URL: userBase, INTERNAL_HTTP_TIMEOUT_MS: "500" });
    const authApp = require("../dist/app").default;
    const prisma = require("../dist/config/prisma").default;
    const testTwilio = require("../dist/clients/twilio.client");
    const otpService = require("../dist/services/otp.service");
    const repository = require("../dist/repositories/auth.repository");
    const refreshRepository = require("../dist/repositories/refresh.repository");
    const { hashPassword } = require("../dist/services/password.service");
    const { registrationLimit, refreshAddressLimit } = require("../dist/middlewares/auth-rate-limit");
    const [{ name: authName }] = await prisma.$queryRaw`SELECT current_database() AS name`;
    const [{ name: userName }] = await userPrisma.$queryRaw`SELECT current_database() AS name`;
    assert.equal(authName, "fruit_auth_phase0312_test");
    assert.equal(userName, "fruit_user_phase0311_test");
    t.after(() => Promise.all([prisma.$disconnect(), userPrisma.$disconnect()]));
    const authBase = await listen(t, authApp);

    const deliveries = new Map();
    let deliveryFailure;
    let smsGate;
    await assert.rejects(testTwilio.sendSmsOtp("+15550000000", "000000"), { errorCode: "OTP_DELIVERY_FAILED" });
    t.mock.method(testTwilio, "sendSmsOtp", async (target, code) => {
        if (smsGate) await smsGate;
        if (deliveryFailure !== "rejected") deliveries.set(target, code);
        if (deliveryFailure) {
            const { AppError } = require("@fruit-management/shared");
            throw new AppError(502, "OTP_DELIVERY_FAILED", "Verification code could not be sent");
        }
    });
    const api = (path, opts) => request(authBase, path, opts);
    const registration = "/register";
    const registrationOtp = registration + "/otp";
    const freshRegistrationLimit = () => registrationLimit.resetKey("127.0.0.1");
    const sendRegistrationOtp = (name, target) => api(client + registrationOtp, { body: { username: name, phone: target } });
    const finishRegistration = (name, target, challengeId, otp = deliveries.get(target), requestId) => api(client + registration, {
        body: { username: name, password, displayName: "  Test Customer  ", phone: target, challengeId, otp },
        requestId,
    });
    const getOtp = (id) => prisma.otpVerification.findUniqueOrThrow({ where: { id } });
    const accountByName = (name) => prisma.account.findUnique({ where: { username: name } });
    const getLogin = (path, name, value = password) => api(path + "/login", { body: { username: name, password: value } });
    const verifyLogin = (path, challengeId, otp) => api(path + "/login/verify", { body: { challengeId, otp } });
    let seeded;

    async function fixtureAccount(role = "CUSTOMER", changes = {}) {
        const userId = crypto.randomUUID();
        const target = phone();
        const created = await request(userBase, userPath, { body: { id: userId, displayName: "Test " + role, phone: target } });
        assert.equal(created.status, 201);
        const user = await prisma.account.create({
            data: { userId, username: username(), passwordHash: await hashPassword(password), role, ...changes },
        });
        return { ...user, phone: target };
    }

    async function beginOtp(path, account) {
        const result = await getLogin(path, account.username);
        assert.equal(result.status, 200);
        assert.equal(result.headers.get("set-cookie"), null);
        assert.equal(result.headers.get("cache-control"), "no-store");
        assert.deepEqual(Object.keys(result.body.data).sort(), ["challengeId", "expiresIn", "resendAfter"]);
        return { id: result.body.data.challengeId, code: deliveries.get(account.phone) };
    }

    async function openSession(path, account) {
        await prisma.otpVerification.updateMany({ where: { target: account.phone }, data: { createdAt: beforeCooldown() } });
        const { id, code } = await beginOtp(path, account);
        const result = await verifyLogin(path, id, code);
        assert.equal(result.status, 200);
        return { result, token: rawCookie(result, path) };
    }

    await t.test("registration consumes a keyed OTP once, assigns CUSTOMER and permits shared phones", async (sub) => {
        freshRegistrationLimit();
        const target = phone();
        const code = sub.mock.method(crypto, "randomInt", (maximum) => {
            assert.equal(maximum, 1_000_000);
            return 1;
        });
        assert.equal(otpService.generateOtp(), "000001");
        const name = username();
        const sent = await sendRegistrationOtp("  " + name.toUpperCase() + "  ", target);
        code.mock.restore();
        assert.equal(sent.status, 200);
        assert.equal(deliveries.get(target), "000001");
        const id = sent.body.data.challengeId;
        const stored = await getOtp(id);
        assert.equal(stored.accountId, null);
        assert.equal(stored.purpose, "REGISTER");
        assert.equal(stored.codeHash, crypto.createHmac("sha256", otpSecret)
            .update(JSON.stringify([id, target, "REGISTER", null, null, "000001"])).digest("hex"));
        assert.equal(stored.expiresAt - stored.createdAt, 300_000);
        assert.equal(sent.body.data.expiresIn, 300);
        assert.equal(sent.body.data.resendAfter, 60);
        const requestId = crypto.randomUUID();
        const created = await finishRegistration(name, target, id, "000001", requestId);
        assert.equal(created.status, 201);
        assert.equal(created.headers.get("set-cookie"), null);
        assert.ok(userCalls.some((call) => call.method === "POST" && call.requestId === requestId));
        const account = await accountByName(name);
        assert.equal(account.role, "CUSTOMER");
        assert.equal(account.userId, created.body.data.userId);
        assert.equal(await prisma.refreshToken.count({ where: { accountId: account.id } }), 0);
        assert.ok((await getOtp(id)).usedAt);
        assert.equal((await userPrisma.user.findUnique({ where: { id: account.userId } })).displayName, "Test Customer");
        assertError(await finishRegistration(username(), target, id), 400, "INVALID_OTP");
        assertError(await sendRegistrationOtp(name, target), 409, "USERNAME_ALREADY_EXISTS");
        freshRegistrationLimit();
        await prisma.otpVerification.update({ where: { id }, data: { createdAt: beforeCooldown() } });
        const second = username();
        const next = await sendRegistrationOtp(second, target);
        assert.equal((await finishRegistration(second, target, next.body.data.challengeId)).status, 201);
        seeded = { ...account, phone: target };
    });

    await t.test("OTP attempts persist, bindings are enforced and resend quota survives failed delivery", async () => {
        const account = await fixtureAccount();
        const { id, code } = await beginOtp(client, account);
        const wrong = code === "123456" ? "123457" : "123456";
        const attempts = await Promise.all(Array.from({ length: 6 }, () => verifyLogin(client, id, wrong)));
        assert.equal(attempts.filter((result) => result.body.errorCode === "INVALID_OTP").length, 4);
        assert.equal(attempts.filter((result) => result.body.errorCode === "OTP_ATTEMPTS_EXCEEDED").length, 2);
        assert.equal((await getOtp(id)).attempts, 5);
        assertError(await verifyLogin(client, id, code), 429, "OTP_ATTEMPTS_EXCEEDED");

        freshRegistrationLimit();
        const target = phone();
        const first = await sendRegistrationOtp(username(), target);
        const firstId = first.body.data.challengeId;
        const firstCode = deliveries.get(target);
        assertError(await verifyLogin(client, firstId, firstCode), 400, "INVALID_OTP");
        assertError(await finishRegistration(username(), phone(), firstId, firstCode), 400, "INVALID_OTP");
        const cooldown = await sendRegistrationOtp(username(), target);
        assertError(cooldown, 429, "OTP_RESEND_TOO_SOON");
        assert.ok(Number(cooldown.headers.get("retry-after")) > 0);

        for (const mode of ["rejected", "ambiguous", undefined]) {
            freshRegistrationLimit();
            await prisma.otpVerification.updateMany({ where: { target }, data: { createdAt: beforeCooldown() } });
            deliveryFailure = mode;
            const replacement = await sendRegistrationOtp(username(), target);
            if (mode) {
                assertError(replacement, 502, "OTP_DELIVERY_FAILED");
                assert.equal((await getOtp(firstId)).usedAt, null);
                assertError(await sendRegistrationOtp(username(), target), 429, "OTP_RESEND_TOO_SOON");
            } else {
                assert.equal(replacement.status, 200);
                assert.ok((await getOtp(firstId)).usedAt);
            }
        }
        deliveryFailure = undefined;
        freshRegistrationLimit();
        await prisma.otpVerification.updateMany({ where: { target }, data: { createdAt: beforeCooldown() } });
        assert.equal((await sendRegistrationOtp(username(), target)).status, 200);
        await prisma.otpVerification.updateMany({ where: { target }, data: { createdAt: beforeCooldown() } });
        assertError(await sendRegistrationOtp(username(), target), 429, "OTP_RATE_LIMIT_EXCEEDED");

        freshRegistrationLimit();
        const concurrentTarget = phone();
        let releaseSms;
        smsGate = new Promise((resolve) => { releaseSms = resolve; });
        const sent = sendRegistrationOtp(username(), concurrentTarget);
        const duplicate = sendRegistrationOtp(username(), concurrentTarget);
        const firstToRespond = await Promise.race([sent, duplicate]);
        releaseSms();
        smsGate = undefined;
        assertError(firstToRespond, 429, "OTP_RESEND_TOO_SOON");
        const results = await Promise.all([sent, duplicate]);
        assert.deepEqual(results.map((result) => result.status).sort(), [200, 429]);
    });

    await t.test("registration handles upstream failure and recovery without deleting a User", async (sub) => {
        for (const mode of ["unavailable", "disconnect", "timeout-before-commit", "timeout-after-commit"]) {
            freshRegistrationLimit();
            const target = phone();
            const name = username();
            const otp = await sendRegistrationOtp(name, target);
            failUserCreate = mode;
            const result = await finishRegistration(name, target, otp.body.data.challengeId);
            failUserCreate = undefined;
            if (mode === "timeout-after-commit") {
                assert.equal(result.status, 201);
                assert.ok(await accountByName(name));
            } else if (mode === "timeout-before-commit") {
                assertError(result, 504, "GATEWAY_TIMEOUT");
                assert.equal(await accountByName(name), null);
            } else {
                assertError(result, 503, "SERVICE_UNAVAILABLE");
                assert.equal(await accountByName(name), null);
            }
            assert.ok((await getOtp(otp.body.data.challengeId)).usedAt);
        }
        const original = repository.createCustomerAccount;
        for (const ambiguous of [false, true]) {
            freshRegistrationLimit();
            const target = phone();
            const name = username();
            const otp = await sendRegistrationOtp(name, target);
            let generated;
            const fault = sub.mock.method(repository, "createCustomerAccount", async (data) => {
                generated = data;
                if (ambiguous) await original(data);
                throw new Error("private database test diagnostic");
            });
            const result = await finishRegistration(name, target, otp.body.data.challengeId);
            fault.mock.restore();
            if (ambiguous) {
                assert.equal(result.status, 201);
                assert.equal(result.body.data.userId, generated.userId);
            } else {
                assertError(result, 500, "REGISTRATION_FAILED");
                assert.equal(await accountByName(name), null);
                assert.doesNotMatch(JSON.stringify(result.body), /private database/);
            }
            assert.ok(await userPrisma.user.findUnique({ where: { id: generated.userId } }));
            const compensation = await request(userBase, userPath + "/" + generated.userId + "/registration-compensation",
                { method: "DELETE" });
            assertError(compensation, 404, "NOT_FOUND");
        }

        freshRegistrationLimit();
        const duplicate = username();
        const firstPhone = phone();
        const secondPhone = phone();
        const issued = await Promise.all([sendRegistrationOtp(duplicate, firstPhone), sendRegistrationOtp(duplicate, secondPhone)]);
        const results = await Promise.all([
            finishRegistration(duplicate, firstPhone, issued[0].body.data.challengeId),
            finishRegistration(duplicate, secondPhone, issued[1].body.data.challengeId),
        ]);
        assert.deepEqual(results.map(({ status }) => status).sort(), [201, 409]);
        assertError(results.find(({ status }) => status === 409), 409, "USERNAME_ALREADY_EXISTS");
    });

    await t.test("login enforces roles, state, phone binding, expiry and one-time session creation", async () => {
        assertError(await api(client + "/login", { body: { username: seeded.username, password }, auth: false }),
            401, "INVALID_INTERNAL_API_KEY");
        assertError(await getLogin(management, seeded.username), 403, "FORBIDDEN");
        for (const role of ["STAFF", "ADMIN"]) {
            const account = await fixtureAccount(role);
            assertError(await getLogin(client, account.username), 403, "FORBIDDEN");
            const { result, token } = await openSession(management, account);
            assert.equal(result.body.data.account.role, role);
            assert.match(result.headers.get("set-cookie"), /Path=\/api\/management\/auth.*HttpOnly.*Secure.*SameSite=Lax/);
            assert.equal(Buffer.from(token, "base64url").length, 32);
            assertError(await api(client + "/refresh", { token }), 401, "INVALID_REFRESH_TOKEN");
        }

        const account = await fixtureAccount();
        const first = await beginOtp(client, account);
        await prisma.account.update({ where: { id: account.id }, data: { isActive: false } });
        assertError(await verifyLogin(client, first.id, first.code), 403, "ACCOUNT_INACTIVE");
        assertError(await getLogin(client, account.username), 403, "ACCOUNT_INACTIVE");
        assertError(await getLogin(client, account.username, "wrong password"), 401, "INVALID_CREDENTIALS");
        await prisma.account.update({ where: { id: account.id }, data: { isActive: true, deletedAt: new Date() } });
        assertError(await getLogin(client, account.username), 403, "ACCOUNT_INACTIVE");
        await prisma.account.update({ where: { id: account.id }, data: { deletedAt: null } });
        const newPhone = phone();
        const changed = await request(userBase, userPath + "/" + account.userId + "/phone", {
            method: "PATCH", body: { phone: newPhone },
        });
        assert.equal(changed.status, 200);
        assertError(await verifyLogin(client, first.id, first.code), 400, "INVALID_OTP");
        const expired = await beginOtp(client, { ...account, phone: newPhone });
        await prisma.otpVerification.update({ where: { id: expired.id }, data: { expiresAt: new Date(Date.now() - 1000), createdAt: beforeCooldown() } });
        assertError(await verifyLogin(client, expired.id, expired.code), 400, "OTP_EXPIRED");
        const current = await beginOtp(client, { ...account, phone: newPhone });
        assertError(await verifyLogin(management, current.id, current.code), 403, "FORBIDDEN");
        const otherAccount = await fixtureAccount();
        await userPrisma.user.update({ where: { id: otherAccount.userId }, data: { phone: newPhone } });
        await prisma.otpVerification.update({ where: { id: current.id }, data: { accountId: otherAccount.id } });
        assertError(await verifyLogin(client, current.id, current.code), 400, "INVALID_OTP");
        await prisma.otpVerification.update({ where: { id: current.id }, data: { accountId: account.id } });
        const simultaneous = await Promise.all(Array.from({ length: 2 }, () => verifyLogin(client, current.id, current.code)));
        assert.deepEqual(simultaneous.map(({ status }) => status).sort(), [200, 400]);
        assert.equal(await prisma.refreshToken.count({ where: { accountId: account.id } }), 1);
    });

    await t.test("JWTs, cookies, atomic refresh and logout keep independent sessions isolated", async (sub) => {
        const account = await fixtureAccount();
        const first = await openSession(client, account);
        const second = await openSession(client, account);
        const { accessToken } = first.result.body.data;
        const claims = jwt.verify(accessToken, jwtSecret, {
            algorithms: ["HS256"], audience: "fruit-management-api", issuer: "fruit-management-auth",
        });
        assert.deepEqual(Object.keys(claims).sort(), ["aud", "exp", "iat", "iss", "role", "sessionType", "sub", "userId"]);
        assert.equal(claims.sub, account.id);
        assert.equal(claims.userId, account.userId);
        assert.equal(claims.role, "CUSTOMER");
        assert.equal(claims.sessionType, "CLIENT");
        assert.equal(claims.exp - claims.iat, 900);
        assert.throws(() => jwt.verify(accessToken, jwtSecret, { algorithms: ["HS256"], clockTimestamp: claims.exp }), { name: "TokenExpiredError" });
        const cookie = first.result.headers.get("set-cookie");
        assert.match(cookie, /Max-Age=604800.*Path=\/api\/client\/auth.*HttpOnly.*Secure.*SameSite=Lax/);
        assert.doesNotMatch(cookie, /Domain=/i);
        assert.equal(Buffer.from(first.token, "base64url").length, 32);
        assert.notEqual(first.token, second.token);
        const tokenHash = crypto.createHash("sha256").update(first.token).digest("hex");
        const stored = await prisma.refreshToken.findUnique({ where: { tokenHash } });
        assert.ok(stored);
        assert.equal(stored.accountId, account.id);
        assert.ok(Math.abs(stored.expiresAt - stored.createdAt - 604_800_000) < 500);
        assert.ok(!JSON.stringify(first.result.body).includes(first.token));
        assertError(await api(client + "/refresh", { token: first.token, requestOrigin: null }), 403, "FORBIDDEN");
        assertError(await api(client + "/logout", { token: first.token, requestOrigin: "https://example.test" }), 403, "FORBIDDEN");
        const ambiguous = cookieName(client) + "=" + first.token + "; " + cookieName(client) + "=" + second.token;
        assertError(await api(client + "/refresh", { rawCookie: ambiguous }), 401, "INVALID_REFRESH_TOKEN");
        assertError(await api(management + "/refresh", { token: first.token }), 401, "INVALID_REFRESH_TOKEN");
        const rotated = await Promise.all(Array.from({ length: 2 }, () => api(client + "/refresh", { token: first.token })));
        const replaced = rotated.find(({ status }) => status === 200);
        const stale = rotated.find(({ status }) => status === 401);
        assert.ok(replaced);
        assertError(stale, 401, "INVALID_REFRESH_TOKEN");
        assert.equal(stale.headers.get("set-cookie"), null);
        assert.equal(replaced.headers.get("cache-control"), "no-store");
        const replacement = rawCookie(replaced, client);
        assert.notEqual(replacement, first.token);

        const failure = sub.mock.method(refreshRepository, "revokeRefresh", async () => { throw new Error("private DB error"); });
        const logoutFailure = await api(client + "/logout", { token: replacement });
        failure.mock.restore();
        assertError(logoutFailure, 500, "INTERNAL_SERVER_ERROR");
        assert.equal(logoutFailure.headers.get("set-cookie"), null);
        for (let index = 0; index < 2; index++) {
            const logout = await api(client + "/logout", { token: replacement });
            assert.equal(logout.status, 200);
            assert.match(logout.headers.get("set-cookie"), /client_refresh_token=; Path=\/api\/client\/auth/);
        }
        assertError(await api(client + "/refresh", { token: replacement }), 401, "INVALID_REFRESH_TOKEN");
        const secondRefresh = await api(client + "/refresh", { token: second.token });
        assert.equal(secondRefresh.status, 200);
        await prisma.account.update({ where: { id: account.id }, data: { isActive: false } });
        assertError(await api(client + "/refresh", { token: rawCookie(secondRefresh, client) }), 401, "INVALID_REFRESH_TOKEN");
        await prisma.account.update({ where: { id: account.id }, data: { isActive: true } });
        const current = await openSession(client, account);
        const expiredHash = crypto.createHash("sha256").update(current.token).digest("hex");
        await prisma.refreshToken.update({ where: { tokenHash: expiredHash }, data: { expiresAt: new Date(Date.now() - 1000) } });
        assertError(await api(client + "/refresh", { token: current.token }), 401, "INVALID_REFRESH_TOKEN");
        assert.equal((await api(client + "/logout", {})).status, 200);
    });

    await t.test("shared rate limits count failures, ignore forged forwarding and carry across rotation", async () => {
        for (const name of [(await fixtureAccount()).username, username()]) {
            const attempts = await Promise.all(Array.from({ length: 6 }, () => getLogin(client, name, "wrong password")));
            assert.equal(attempts.filter(({ status }) => status === 401).length, 5);
            const limited = attempts.find(({ status }) => status === 429);
            assertError(limited, 429, "RATE_LIMIT_EXCEEDED");
            assert.ok(Number(limited.headers.get("retry-after")) > 0);
        }
        freshRegistrationLimit();
        for (let i = 1; i <= 6; i++) {
            const result = await api(client + registrationOtp, {
                body: { username: "", phone: phone() }, forwardedFor: "192.0.2." + i,
            });
            assertError(result, i <= 5 ? 400 : 429, i <= 5 ? "VALIDATION_ERROR" : "RATE_LIMIT_EXCEEDED");
        }
        const session = await openSession(client, await fixtureAccount());
        refreshAddressLimit.resetKey("127.0.0.1");
        let token = session.token;
        for (let i = 0; i < 30; i++) {
            const response = await api(client + "/refresh", { token });
            assert.equal(response.status, 200);
            token = rawCookie(response, client);
            await delay(1);
        }
        const limited = await api(client + "/refresh", { token });
        assertError(limited, 429, "RATE_LIMIT_EXCEEDED");
        assert.ok(Number(limited.headers.get("retry-after")) > 0);
        refreshAddressLimit.resetKey("127.0.0.1");
        for (let i = 0; i < 31; i++) {
            const token = i % 2 === 0 ? undefined : crypto.randomBytes(32).toString("base64url");
            const invalid = await api(client + "/refresh", { token });
            assertError(invalid, i < 30 ? 401 : 429, i < 30 ? "INVALID_REFRESH_TOKEN" : "RATE_LIMIT_EXCEEDED");
        }
    });
});
