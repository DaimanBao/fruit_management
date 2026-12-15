import assert from "node:assert/strict";
import test from "node:test";
import { AppError } from "@fruit-management/shared";
import { CheckoutIdempotency } from "../src/services/checkout-idempotency";

test("concurrent checkout requests reject duplicates and replay the successful order", async () => {
    const idempotency = new CheckoutIdempotency<{ id: string }>();
    let operationCount = 0;
    let completeCheckout!: (order: { id: string }) => void;
    const operation = () => {
        operationCount += 1;
        return new Promise<{ id: string }>((resolve) => {
            completeCheckout = resolve;
        });
    };

    const concurrentRequests = Promise.allSettled([
        idempotency.execute("customer-1", "checkout-key-1", operation),
        idempotency.execute("customer-1", "checkout-key-1", operation),
    ]);
    await Promise.resolve();
    completeCheckout({ id: "order-1" });

    const [firstRequest, duplicateRequest] = await concurrentRequests;
    assert.equal(firstRequest.status, "fulfilled");
    assert.deepEqual(firstRequest.value, { id: "order-1" });
    assert.equal(duplicateRequest.status, "rejected");
    if (duplicateRequest.status === "rejected") {
        assert.ok(duplicateRequest.reason instanceof AppError);
        assert.equal(duplicateRequest.reason.errorCode, "DUPLICATE_REQUEST");
        assert.equal(duplicateRequest.reason.statusCode, 409);
    }

    assert.deepEqual(
        await idempotency.execute("customer-1", "checkout-key-1", operation),
        { id: "order-1" },
    );
    assert.equal(operationCount, 1);

    assert.deepEqual(
        await idempotency.execute("customer-2", "checkout-key-1", async () => {
            operationCount += 1;
            return { id: "order-2" };
        }),
        { id: "order-2" },
    );
    assert.equal(operationCount, 2);
});
