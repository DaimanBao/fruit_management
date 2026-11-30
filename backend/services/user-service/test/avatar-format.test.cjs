const assert = require("node:assert/strict");
const { test } = require("node:test");
const { png } = require("./user-fixture.cjs");
const { detectAvatarFormat } = require("../dist/validators/avatar.validator");

const jpeg = Buffer.from(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQb/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCWAHJ5/9k=",
    "base64",
);
const webp = Buffer.from("UklGRjYAAABXRUJQVlA4ICoAAACQAQCdASoBAAEAAUAmJaACdLoAA5gA/vDEC+hRsomKf/ylfuy9JOjwAAA=", "base64");

test("detects JPEG, PNG, and WebP from content and rejects incomplete signatures", () => {
    for (const [file, format] of [[jpeg, "jpg"], [png, "png"], [webp, "webp"]]) {
        assert.equal(detectAvatarFormat(file), format);
        assert.throws(() => detectAvatarFormat(file.subarray(0, 16)), { errorCode: "INVALID_IMAGE_FORMAT" });
    }
    assert.throws(() => detectAvatarFormat(Buffer.from("not an image")), { errorCode: "INVALID_IMAGE_FORMAT" });
});
