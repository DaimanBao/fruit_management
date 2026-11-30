const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { Writable } = require("node:stream");
const { test } = require("node:test");
const { crc32 } = require("node:zlib");
const { v2: cloudinary } = require("cloudinary");
const {
    assertError, avatarForm, avatarPath, managementPath, png, profilePath, servicePath, startUserFixture,
} = require("./user-fixture.cjs");

const mockCloud = "fixture-cloud";
const cloudCredentials = {
    CLOUDINARY_CLOUD_NAME: mockCloud,
    CLOUDINARY_API_KEY: "123456789",
    CLOUDINARY_API_SECRET: "fixture-secret",
};

test("User Service HTTP and PostgreSQL integration", { skip: !process.env.USER_TEST_DATABASE_URL }, async (t) => {
    const { call, create, prisma } = await startUserFixture(t, cloudCredentials);

    await t.test("creates and retrieves nullable profiles and enforces ownership", async () => {
        const requestId = randomUUID();
        const health = await call("/health", { auth: false });
        assert.equal(health.status, 200);
        assert.deepEqual(health.body, { status: "ok", service: "User Service" });

        const user = await create("  Nguyen Van A  ");
        const other = await create("Other customer");
        assert.deepEqual(Object.keys(user).sort(), [
            "address", "createdAt", "displayName", "email", "id", "image", "phone", "updatedAt",
        ]);
        assert.equal(user.displayName, "Nguyen Van A");
        for (const field of ["email", "address", "image"]) assert.equal(user[field], null);
        for (const field of ["createdAt", "updatedAt"]) assert.equal(new Date(user[field]).toISOString(), user[field]);
        assert.equal(user.phone, other.phone);
        const duplicate = await call(servicePath, {
            method: "POST", body: { id: user.id, displayName: "Duplicate", phone: other.phone },
        });
        assertError(duplicate, 409, "USER_ALREADY_EXISTS");
        assert.equal((await call(servicePath + "/" + user.id)).body.data.displayName, user.displayName);

        for (const payload of [
            { id: "invalid", displayName: "Name", phone: user.phone },
            { id: randomUUID(), displayName: "   ", phone: user.phone },
            { id: randomUUID(), displayName: "a".repeat(101), phone: user.phone },
            { id: randomUUID(), displayName: "Name", phone: "0912345678" },
            { id: randomUUID(), displayName: "Name", phone: user.phone, email: null },
        ]) assertError(await call(servicePath, { method: "POST", body: payload }), 400, "VALIDATION_ERROR");

        const response = await call(profilePath + "?id=" + other.id, {
            userId: user.id, headers: { "x-request-id": requestId },
        });
        assert.deepEqual(response.body.data, user);
        assert.equal(response.headers.get("x-request-id"), requestId);
        assertError(await call(profilePath, { userId: randomUUID() }), 404, "USER_NOT_FOUND");
        assertError(await call(profilePath, { userId: user.id, auth: false }), 401, "INVALID_INTERNAL_API_KEY");
        assertError(await call(profilePath), 401, "INVALID_USER_CONTEXT");
        for (const role of ["STAFF", "ADMIN"]) {
            assertError(await call(profilePath, { userId: user.id, role }), 403, "FORBIDDEN");
        }
        assertError(await call(servicePath + "/not-a-uuid"), 400, "VALIDATION_ERROR");
        assertError(await call(servicePath + "/" + randomUUID()), 404, "USER_NOT_FOUND");
    });

    await t.test("patches only allowed fields and supports clearing the address", async () => {
        const user = await create();
        const patch = (body) => call(profilePath, { userId: user.id, method: "PATCH", body });
        assert.equal((await patch({ address: "  Quy Nhon  " })).body.data.address, "Quy Nhon");
        const response = await patch({ displayName: "  Updated  " });
        assert.equal(response.body.data.displayName, "Updated");
        assert.equal(response.body.data.address, "Quy Nhon");
        assert.equal(response.body.data.phone, user.phone);
        assert.equal((await patch({ address: null })).body.data.address, null);
        const unicodeName = "\u{1F34A}".repeat(100);
        assert.equal((await patch({ displayName: unicodeName })).body.data.displayName, unicodeName);
        for (const body of [
            {}, { displayName: " " }, { displayName: unicodeName + "a" }, { address: "a".repeat(256) }, { role: "ADMIN" },
            ...Object.keys(user).filter((key) => !["displayName", "address"].includes(key))
                .map((key) => ({ displayName: "Ignored", [key]: user[key] })),
        ]) assertError(await patch(body), 400, "VALIDATION_ERROR");
        assert.equal((await call(profilePath, { userId: user.id })).body.data.displayName, unicodeName);
        assertError(await call(profilePath, {
            userId: randomUUID(), method: "PATCH", body: { displayName: "Missing" },
        }), 404, "USER_NOT_FOUND");
    });

    await t.test("accepts canonical shared phones and serializes concurrent email uniqueness at PostgreSQL", async () => {
        const one = await create();
        const two = await create();
        const update = (id, field, value) => call(servicePath + "/" + id + "/" + field, {
            method: "PATCH", body: { [field]: value },
        });
        const getByEmail = (email) => call(servicePath + "/by-email?email=" + encodeURIComponent(email));
        const remove = (id) => call(servicePath + "/" + id + "/email", { method: "DELETE" });

        for (const value of ["0912345678", "+84 912345678", "+001234", "+1234567890123456", " +84912345678 "]) {
            assertError(await update(one.id, "phone", value), 400, "VALIDATION_ERROR");
        }
        const phone = "+12025550123";
        for (const id of [one.id, two.id]) {
            const result = await update(id, "phone", phone);
            assert.equal(result.status, 200);
            assert.equal(result.body.data.phone, phone);
        }
        assertError(await update(randomUUID(), "phone", phone), 404, "USER_NOT_FOUND");

        const email = randomUUID() + "@example.test";
        assertError(await getByEmail("invalid"), 400, "VALIDATION_ERROR");
        assertError(await getByEmail(email), 404, "USER_NOT_FOUND");
        assertError(await call(servicePath + "/by-email?email=a%40b.test&email=c%40d.test"), 400, "VALIDATION_ERROR");
        assertError(await update(one.id, "email", "bad@"), 400, "VALIDATION_ERROR");
        assertError(await update(randomUUID(), "email", email), 404, "USER_NOT_FOUND");
        const sameEmail = " " + email.toUpperCase() + " ";
        const outcomes = await Promise.all([update(one.id, "email", sameEmail), update(two.id, "email", email)]);
        const success = outcomes.find(({ status }) => status === 200);
        assert.ok(success);
        assertError(outcomes.find(({ status }) => status === 409), 409, "EMAIL_ALREADY_EXISTS");
        const winner = success.body.data.id;
        const loser = winner === one.id ? two.id : one.id;
        assert.equal(success.body.data.email, email);
        assert.equal((await getByEmail(sameEmail)).body.data.id, winner);
        assertError(await update(loser, "email", sameEmail), 409, "EMAIL_ALREADY_EXISTS");
        assert.equal((await update(winner, "email", sameEmail)).status, 200);
        assertError(await call(servicePath + "/" + winner + "/email", {
            method: "DELETE", body: { email: "protected@example.test" },
        }), 400, "VALIDATION_ERROR");
        for (let index = 0; index < 2; index++) {
            const result = await remove(winner);
            assert.equal(result.status, 200);
            assert.equal(result.body.data.email, null);
        }
        assertError(await getByEmail(email), 404, "USER_NOT_FOUND");
        assertError(await remove(randomUUID()), 404, "USER_NOT_FOUND");
    });

    await t.test("restricts management and verifies scoped search, pagination, and ordering in PostgreSQL", async () => {
        const { userService } = require("../dist/services/user.service");
        const { userListQuery } = require("../dist/validators/user.validator");
        const one = await create("Nguyen With % sign", "+12025550101");
        const two = await create("Tran", "+12025550202");
        const three = await create("Nguyen Excluded", one.phone);
        const tag = randomUUID().slice(0, 8);
        const email = "SEARCH-" + tag + "@example.test";
        await prisma.user.update({ where: { id: two.id }, data: { email: email.toLowerCase() } });
        // Give both customers the same primary ordering value so the tie-breaker is observable.
        await prisma.user.updateMany({
            where: { id: { in: [one.id, two.id] } }, data: { createdAt: new Date("2020-01-01T00:00:00Z") },
        });
        const ids = [one.id, two.id];
        const list = (query, scope = ids) => userService.listCustomers(scope, userListQuery.parse(query));
        const defaultList = await list({});
        assert.deepEqual(defaultList.pagination, { page: 1, limit: 20, totalItems: 2, totalPages: 1 });
        assert.deepEqual(defaultList.data.map(({ id }) => id), [...ids].sort());
        const paged = await list({ page: "2", limit: "1" });
        assert.deepEqual(paged.pagination, { page: 2, limit: 1, totalItems: 2, totalPages: 2 });
        assert.equal(paged.data[0].id, [...ids].sort()[1]);
        assert.equal((await list({ limit: "100" })).pagination.limit, 100);
        for (const search of [" nGuYeN ", "50101", "%"]) assert.equal((await list({ search })).data[0].id, one.id);
        assert.equal((await list({ search: email.toUpperCase() })).data[0].id, two.id);
        assert.deepEqual(await list({ search: "  " }), defaultList);
        assert.deepEqual(await list({ search: "no-result" }), {
            data: [], pagination: { page: 1, limit: 20, totalItems: 0, totalPages: 0 },
        });
        assert.equal((await list({}, [])).pagination.totalItems, 0);
        assert.equal((await list({ page: "10", limit: "1" })).data.length, 0);
        await prisma.user.update({ where: { id: two.id }, data: { createdAt: new Date("2021-01-01T00:00:00Z") } });
        assert.deepEqual((await list({})).data.map(({ id }) => id), [two.id, one.id]);

        assertError(await call(managementPath), 401, "INVALID_USER_CONTEXT");
        assertError(await call(managementPath, { userId: one.id, auth: false }), 401, "INVALID_INTERNAL_API_KEY");
        for (const path of [managementPath, managementPath + "/" + one.id]) {
            assertError(await call(path, { userId: one.id }), 403, "FORBIDDEN");
        }
        for (const role of ["STAFF", "ADMIN"]) {
            const actor = { userId: three.id, role };
            const listing = await call(managementPath, actor);
            assertError(listing, 403, "FORBIDDEN");
            assert.equal(listing.body.message, "Customer profile scope is unavailable");
            for (const id of [one.id, three.id, randomUUID()]) {
                assertError(await call(managementPath + "/" + id, actor), 403, "FORBIDDEN");
            }
            assertError(await call(managementPath + "/invalid", actor), 400, "VALIDATION_ERROR");
            for (const query of [
                "page=0", "limit=101", "page=1.5", "limit=-1", "page=1e2", "limit=2&limit=3", "order=name",
                "page=9007199254740991&limit=20",
            ]) assertError(await call(managementPath + "?" + query, actor), 400, "VALIDATION_ERROR");
        }
    });

    await t.test("validates avatar uploads and persists or cleans up only the intended assets", async (t) => {
        const { managedAvatarPublicId } = require("../dist/clients/cloudinary.client");
        const { userRepository } = require("../dist/repositories/user.repository");
        const assets = new Set();
        const uploaded = [];
        const deleted = [];
        let providerMode = "success";
        let cleanupFails = false;
        let waitForUpload;
        const sdkUrl = (publicId) => "https://res.cloudinary.com/" + mockCloud + "/image/upload/v123/" + publicId + ".png";

        t.mock.method(cloudinary.uploader, "upload_stream", (options, callback) => new Writable({
            async write(buffer, _encoding, done) {
                done();
                uploaded.push(options.public_id);
                assert.equal(options.overwrite, false);
                assert.equal(options.resource_type, "image");
                assert.deepEqual(options.allowed_formats, ["png"]);
                assert.ok(buffer.subarray(0, 8).equals(png.subarray(0, 8)));
                if (waitForUpload) await waitForUpload();
                if (providerMode === "failure") return callback({ http_code: 500, message: "provider-private-info" });
                if (providerMode === "decode") return callback({ http_code: 400, message: "Invalid image file" });
                assets.add(options.public_id);
                const secureUrl = sdkUrl(options.public_id);
                callback(undefined, {
                    public_id: options.public_id,
                    secure_url: providerMode === "invalid-url" ? secureUrl + "?external=1" : secureUrl,
                    resource_type: "image", type: "upload", format: "png", width: 1, height: 1,
                });
            },
        }));
        t.mock.method(cloudinary.uploader, "destroy", async (id) => {
            deleted.push(id);
            if (cleanupFails) throw new Error("provider-private-info");
            return { result: assets.delete(id) ? "ok" : "not found" };
        });

        const user = await create();
        const put = (body = avatarForm(), auth = {}) => call(avatarPath, {
            method: "PUT", body, userId: user.id, ...auth,
        });
        const remove = () => call(avatarPath, { method: "DELETE", userId: user.id });
        const readUrl = async () => (await call(profilePath, { userId: user.id })).body.data.image;
        const tooLarge = Buffer.alloc(5 * 1024 * 1024 + 1);
        const multiple = avatarForm();
        multiple.append("avatar", new Blob([png]), "other.png");
        const extraField = avatarForm();
        extraField.append("other", "surplus");
        assertError(await put(avatarForm(tooLarge), { auth: false }), 401, "INVALID_INTERNAL_API_KEY");
        assertError(await put(avatarForm(tooLarge), { role: "STAFF" }), 403, "FORBIDDEN");
        assertError(await put(avatarForm(), { userId: undefined }), 401, "INVALID_USER_CONTEXT");
        assertError(await put(avatarForm(), { userId: randomUUID() }), 404, "USER_NOT_FOUND");
        assertError(await put({ avatar: "not-multipart" }), 400, "VALIDATION_ERROR");
        assertError(await put(new FormData()), 400, "VALIDATION_ERROR");
        assertError(await put(avatarForm(png, "picture")), 400, "VALIDATION_ERROR");
        assertError(await put(multiple), 400, "VALIDATION_ERROR");
        assertError(await put(extraField), 400, "VALIDATION_ERROR");
        assertError(await put(avatarForm(tooLarge)), 413, "IMAGE_TOO_LARGE");
        assertError(await put(avatarForm(png.subarray(0, 24))), 400, "INVALID_IMAGE_FORMAT");
        assertError(await put(avatarForm(Buffer.from("GIF89a invalid"), "avatar", "image/gif")),
            400, "INVALID_IMAGE_FORMAT");
        assert.equal(uploaded.length, 0);

        const first = await put(avatarForm(png, "avatar", "text/plain"));
        assert.equal(first.status, 200);
        assert.equal(first.body.data.image, sdkUrl(uploaded[0]));
        assert.equal(await readUrl(), first.body.data.image);
        assertError(await call(avatarPath, {
            method: "DELETE", userId: user.id, body: { image: first.body.data.image },
        }), 400, "VALIDATION_ERROR");

        providerMode = "decode";
        assertError(await put(), 400, "INVALID_IMAGE_FORMAT");
        providerMode = "failure";
        const failure = await put();
        assertError(failure, 502, "IMAGE_UPLOAD_FAILED");
        assert.doesNotMatch(JSON.stringify(failure.body), /provider-private-info/);
        assert.equal(await readUrl(), first.body.data.image);
        providerMode = "invalid-url";
        assertError(await put(), 502, "IMAGE_UPLOAD_FAILED");
        assert.equal(deleted.at(-1), uploaded.at(-1));
        assert.equal(await readUrl(), first.body.data.image);
        providerMode = "success";

        const failureMock = t.mock.method(userRepository, "replaceImage", async () => {
            throw new Error("database-private-info");
        });
        const failedWrite = await put();
        assertError(failedWrite, 500, "INTERNAL_SERVER_ERROR");
        assert.doesNotMatch(JSON.stringify(failedWrite.body), /database-private-info/);
        assert.equal(deleted.at(-1), uploaded.at(-1));
        assert.equal(await readUrl(), first.body.data.image);
        failureMock.mock.restore();

        cleanupFails = true;
        const textChunk = Buffer.alloc(5 * 1024 * 1024 - png.length, 0x61);
        textChunk.writeUInt32BE(textChunk.length - 12, 0);
        textChunk.write("tEXtpadding\0", 4);
        textChunk.writeUInt32BE(crc32(textChunk.subarray(4, -4)), textChunk.length - 4);
        const maxSizePng = Buffer.concat([png.subarray(0, -12), textChunk, png.subarray(-12)]);
        const second = await put(avatarForm(maxSizePng));
        assert.equal(second.status, 200);
        assert.equal(deleted.at(-1), uploaded[0]);
        assert.equal(await readUrl(), second.body.data.image);
        assert.equal((await remove()).body.data.image, null);
        const deletedCount = deleted.length;
        assert.equal((await remove()).body.data.image, null);
        assert.equal(deleted.length, deletedCount);
        cleanupFails = false;

        // A lost commit acknowledgement must not delete the avatar already referenced by PostgreSQL.
        const originalReplace = userRepository.replaceImage;
        const lostAck = t.mock.method(userRepository, "replaceImage", async (...args) => {
            await originalReplace(...args);
            throw new Error("commit acknowledgement lost");
        });
        assertError(await put(), 500, "INTERNAL_SERVER_ERROR");
        const committed = uploaded.at(-1);
        assert.equal(await readUrl(), sdkUrl(committed));
        assert.equal(assets.has(committed), true);
        lostAck.mock.restore();

        let unblock;
        let uploadsPending = 0;
        const uploadGate = new Promise((resolve) => { unblock = resolve; });
        let bothUploaded;
        const both = new Promise((resolve) => { bothUploaded = resolve; });
        waitForUpload = async () => {
            if (++uploadsPending === 2) bothUploaded();
            await uploadGate;
        };
        const firstReplace = put();
        const secondReplace = put();
        const overlapReady = AbortSignal.timeout(5000);
        try {
            await Promise.race([both, new Promise((_, reject) => {
                overlapReady.addEventListener("abort", () => reject(overlapReady.reason), { once: true });
            })]);
            assert.equal((await remove()).status, 200);
        } finally {
            unblock();
        }
        const updates = await Promise.all([firstReplace, secondReplace]);
        waitForUpload = undefined;
        assert.deepEqual(updates.map(({ status }) => status), [200, 200]);
        const current = managedAvatarPublicId(user.id, await readUrl());
        const contenders = uploaded.slice(-2);
        assert.ok(contenders.includes(current));
        for (const id of contenders) assert.equal(assets.has(id), id === current);
        assert.equal(assets.has(committed), false);
        assert.equal((await remove()).body.data.image, null);
        assert.equal(assets.has(current), false);

        const otherUserAsset = "fruit-management/users/avatars/" + randomUUID() + "/" + randomUUID();
        for (const external of [
            sdkUrl(otherUserAsset), sdkUrl(current).replace(mockCloud, "other-cloud"),
            sdkUrl(current).replace("res.cloudinary.com", "example.com"),
            sdkUrl(current).replace("/v123/", "/w_100/v123/"), sdkUrl(current) + "#fragment",
        ]) {
            const deleteCount = deleted.length;
            await prisma.user.update({ where: { id: user.id }, data: { image: external } });
            assert.equal((await remove()).body.data.image, null);
            assert.equal(deleted.length, deleteCount);
        }
    });
});
