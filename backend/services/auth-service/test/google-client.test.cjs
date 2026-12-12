const test = require("node:test");
const assert = require("node:assert/strict");

function setAuthEnv() {
    process.env.NODE_ENV = "test";
    process.env.INTERNAL_API_KEY = "a".repeat(32);
    process.env.JWT_ACCESS_SECRET = "b".repeat(32);
    process.env.OTP_HASH_SECRET = "c".repeat(32);
    process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/auth_test";
    process.env.GOOGLE_CLIENT_ID = "test-google-client-id.apps.googleusercontent.com";
}

test("verifyGoogleIdToken accepts verified Google token matching GOOGLE_CLIENT_ID", async () => {
    setAuthEnv();
    const { verifyGoogleIdToken } = require("../dist/clients/google.client.js");
    const originalFetch = global.fetch;

    global.fetch = async (url) => {
        assert.ok(String(url).includes("tokeninfo?id_token=valid-token"));
        return new Response(JSON.stringify({
            sub: "google-sub-123",
            aud: "test-google-client-id.apps.googleusercontent.com",
            email: "Customer@Example.com",
            email_verified: "true",
            name: "Customer Name",
        }), { status: 200, headers: { "content-type": "application/json" } });
    };

    try {
        const identity = await verifyGoogleIdToken("valid-token");
        assert.deepEqual(identity, {
            sub: "google-sub-123",
            email: "customer@example.com",
            name: "Customer Name",
        });
    } finally {
        global.fetch = originalFetch;
    }
});

test("verifyGoogleIdToken rejects unverified email or mismatched audience", async () => {
    setAuthEnv();
    const { verifyGoogleIdToken } = require("../dist/clients/google.client.js");
    const originalFetch = global.fetch;

    global.fetch = async () => new Response(JSON.stringify({
        sub: "google-sub-123",
        aud: "test-google-client-id.apps.googleusercontent.com",
        email: "customer@example.com",
        email_verified: "false",
    }), { status: 200, headers: { "content-type": "application/json" } });

    try {
        await assert.rejects(() => verifyGoogleIdToken("unverified"), (err) => err.statusCode === 401 && err.errorCode === "GOOGLE_AUTH_FAILED");
    } finally {
        global.fetch = originalFetch;
    }
});
