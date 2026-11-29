const assert = require("node:assert/strict");
const { existsSync, readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");
const { v2: cloudinary } = require("cloudinary");
const dotenv = require("dotenv");
const { avatarForm, avatarPath, startUserFixture } = require("./user-fixture.cjs");

test("uploads, replaces and removes temporary assets in Cloudinary", {
    skip: process.env.USER_TEST_CLOUDINARY !== "1",
    timeout: 120_000,
}, async (t) => {
    assert.ok(process.env.USER_TEST_DATABASE_URL, "An isolated User test database is required");
    const envPath = resolve(__dirname, "../.env");
    const localEnv = existsSync(envPath) ? dotenv.parse(readFileSync(envPath)) : {};
    const credentials = {
        CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME || localEnv.CLOUDINARY_CLOUD_NAME,
        CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY || localEnv.CLOUDINARY_API_KEY,
        CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET || localEnv.CLOUDINARY_API_SECRET,
    };
    assert.ok(Object.values(credentials).every(Boolean), "Cloudinary credentials are not configured");
    const { call, create } = await startUserFixture(t, credentials);
    const { destroyAvatar, managedAvatarPublicId } = require("../dist/clients/cloudinary.client");
    const user = await create("Temporary avatar integration test");
    const issuedIds = new Set();
    const destroyedIds = new Set();
    const originalUpload = cloudinary.uploader.upload_stream;
    const originalDestroy = cloudinary.uploader.destroy;
    t.mock.method(cloudinary.uploader, "upload_stream", function (options, callback) {
        issuedIds.add(options.public_id);
        return originalUpload.call(this, options, callback);
    });
    t.mock.method(cloudinary.uploader, "destroy", async function (id, options) {
        const result = await originalDestroy.call(this, id, options);
        if (issuedIds.has(id) && result.result === "ok") destroyedIds.add(id);
        return result;
    });

    let verificationError;
    try {
        const put = () => call(avatarPath, { method: "PUT", userId: user.id, body: avatarForm() });
        const first = await put();
        assert.equal(first.status, 200, "Cloudinary upload failed");
        const firstId = managedAvatarPublicId(user.id, first.body.data.image);
        assert.ok(issuedIds.has(firstId), "Stored URL must recover the requested asset ID");
        const second = await put();
        assert.equal(second.status, 200, "Cloudinary replacement failed");
        const secondId = managedAvatarPublicId(user.id, second.body.data.image);
        assert.ok(issuedIds.has(secondId), "Replacement URL must recover the requested asset ID");
        assert.ok(secondId !== firstId, "Replacement must create a unique asset");
        assert.ok(destroyedIds.has(firstId), "Cloudinary did not confirm previous asset deletion");
        const removed = await call(avatarPath, { method: "DELETE", userId: user.id });
        assert.equal(removed.status, 200);
        assert.equal(removed.body.data.image, null);
        assert.ok(destroyedIds.has(secondId), "Cloudinary did not confirm current asset deletion");
        assert.equal(issuedIds.size, 2);
    } catch (error) {
        verificationError = error;
    }
    let cleanupFailures = 0;
    for (const id of issuedIds) {
        if (destroyedIds.has(id)) continue;
        try {
            await destroyAvatar(user.id, id);
        } catch {
            cleanupFailures++;
        }
    }
    if (cleanupFailures > 0) t.diagnostic("Cloudinary did not confirm all temporary asset cleanup attempts");
    if (verificationError) throw verificationError;
    assert.equal(cleanupFailures, 0);
});
