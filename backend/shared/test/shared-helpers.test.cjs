const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createPagination, hasPrismaErrorCode } = require("../dist");

test("createPagination returns the existing pagination shape for empty and populated pages", () => {
    assert.deepEqual(createPagination(1, 20, 0), {
        page: 1,
        limit: 20,
        totalItems: 0,
        totalPages: 0,
    });
    assert.deepEqual(createPagination(2, 10, 21), {
        page: 2,
        limit: 10,
        totalItems: 21,
        totalPages: 3,
    });
});

test("hasPrismaErrorCode recognizes Prisma known request errors by their public error fields", () => {
    const error = new Error("Unique constraint failed");
    error.name = "PrismaClientKnownRequestError";
    Object.assign(error, { code: "P2002", clientVersion: "7.0.0" });

    assert.equal(hasPrismaErrorCode(error, "P2002"), true);
    assert.equal(hasPrismaErrorCode(error, "P2025"), false);
    assert.equal(hasPrismaErrorCode(Object.assign(new Error("Other"), { code: "P2002" }), "P2002"), false);
    assert.equal(hasPrismaErrorCode({ code: "P2002", clientVersion: "7.0.0" }, "P2002"), false);
});
