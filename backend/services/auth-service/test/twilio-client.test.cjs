const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { test } = require("node:test");
const twilio = require("twilio");

test("the Twilio SDK sends a single Programmable Messaging request and sanitizes provider failures", async (t) => {
    // Synthetic settings exercise the SDK with its network transport replaced.
    const accountSid = "AC" + "0".repeat(32);
    const sender = "+15550000000";
    Object.assign(process.env, {
        NODE_ENV: "test",
        DATABASE_URL: "postgresql://test:test@127.0.0.1:14601/fruit_auth_phase0312_test",
        INTERNAL_API_KEY: "twilio-test-key",
        JWT_ACCESS_SECRET: randomBytes(32).toString("base64url"),
        OTP_HASH_SECRET: randomBytes(32).toString("base64url"),
        TWILIO_ACCOUNT_SID: accountSid,
        TWILIO_AUTH_TOKEN: "0".repeat(32),
        TWILIO_PHONE_NUMBER: sender,
        USER_SERVICE_URL: "http://127.0.0.1:14602",
    });
    const recipient = "+15550000001";
    let mode = "queued";
    const transport = t.mock.method(twilio.RequestClient.prototype, "request", async function (options) {
        assert.equal(this.autoRetry, false);
        assert.equal(options.method, "post");
        assert.equal(options.uri, "https://api.twilio.com/2010-04-01/Accounts/" + accountSid + "/Messages.json");
        assert.equal(options.data.To, recipient);
        assert.equal(options.data.From, sender);
        assert.match(options.data.Body, /\b000001\b/);
        if (mode === "timeout") throw new Error("private Twilio timeout and credentials");
        return { statusCode: 201, body: { sid: "SM" + "1".repeat(32), status: mode } };
    });
    const { sendSmsOtp } = require("../dist/clients/twilio.client");
    await sendSmsOtp(recipient, "000001");
    for (const failure of ["undelivered", "timeout"]) {
        mode = failure;
        await assert.rejects(sendSmsOtp(recipient, "000001"), (error) => {
            assert.equal(error.errorCode, "OTP_DELIVERY_FAILED");
            assert.doesNotMatch(error.message, /private|credentials|000001/);
            return true;
        });
    }
    assert.equal(transport.mock.callCount(), 3);
});
