const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { test } = require("node:test");
const nodemailer = require("nodemailer");

test("Nodemailer sends an Email OTP via SMTP and sanitizes provider failures", async (t) => {
    const sender = "sender@example.com";
    const recipient = "customer@example.com";
    Object.assign(process.env, {
        NODE_ENV: "test",
        DATABASE_URL: "postgresql://test:test@127.0.0.1:14601/fruit_auth_phase0312_test",
        INTERNAL_API_KEY: "smtp-test-key",
        JWT_ACCESS_SECRET: randomBytes(32).toString("base64url"),
        OTP_HASH_SECRET: randomBytes(32).toString("base64url"),
        SMTP_HOST: "smtp.gmail.com",
        SMTP_PORT: "587",
        SMTP_SECURE: "false",
        SMTP_USER: sender,
        SMTP_PASSWORD: "secret-app-password",
        SMTP_FROM: sender,
        USER_SERVICE_URL: "http://127.0.0.1:14602",
    });

    let shouldFail = false;
    const sendMail = t.mock.fn(async (mail) => {
        assert.equal(mail.from, sender);
        assert.equal(mail.to, recipient);
        assert.match(mail.text, /\b000042\b/);
        if (shouldFail) throw new Error("EAUTH Invalid login: secret-app-password");
        return { messageId: "msg-1" };
    });
    t.mock.method(nodemailer, "createTransport", (options) => {
        assert.equal(options.host, "smtp.gmail.com");
        assert.equal(options.port, 587);
        assert.equal(options.secure, false);
        assert.equal(options.auth.user, sender);
        assert.equal(options.auth.pass, "secret-app-password");
        return { sendMail };
    });

    const { sendEmailOtp } = require("../dist/clients/smtp.client");
    await sendEmailOtp(recipient, "000042");

    shouldFail = true;
    await assert.rejects(sendEmailOtp(recipient, "000042"), (error) => {
        assert.equal(error.statusCode, 502);
        assert.equal(error.errorCode, "OTP_DELIVERY_FAILED");
        assert.doesNotMatch(error.message, /secret-app-password|EAUTH|000042/);
        return true;
    });
    assert.equal(sendMail.mock.callCount(), 2);
});
