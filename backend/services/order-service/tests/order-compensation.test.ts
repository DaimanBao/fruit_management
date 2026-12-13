import assert from "node:assert/strict";
import test from "node:test";
import {
    executeCheckoutSideEffects,
    type CheckoutSideEffects,
} from "../src/services/checkout-orchestration";

function createSideEffects(
    calls: string[],
    overrides: Partial<CheckoutSideEffects> = {},
): CheckoutSideEffects {
    return {
        deductStock: async () => { calls.push("deduct"); },
        reserveVoucher: async () => { calls.push("reserve"); },
        createPayment: async () => { calls.push("payment"); },
        removePurchasedCartItems: async () => { calls.push("remove-cart"); },
        cancelPayment: async () => { calls.push("cancel-payment"); },
        releaseVoucher: async () => { calls.push("release-voucher"); },
        restoreStock: async () => { calls.push("restore-stock"); },
        markOrderCancelled: async (reason) => { calls.push(`cancel-order:${reason}`); },
        onCompensationFailure: () => {},
        ...overrides,
    };
}

test("releases a reserved voucher, restores stock, and cancels order when payment creation fails", async () => {
    const calls: string[] = [];
    const failure = new Error("payment unavailable");
    const effects = createSideEffects(calls, {
        createPayment: async () => {
            calls.push("payment");
            throw failure;
        },
    });

    await assert.rejects(
        executeCheckoutSideEffects(effects, [{ supplierProductId: "product-1", quantity: 2 }], true),
        (error: unknown) => error === failure,
    );

    assert.deepEqual(calls, [
        "deduct",
        "reserve",
        "payment",
        "cancel-payment",
        "release-voucher",
        "restore-stock",
        "cancel-order:Checkout failed: payment creation error",
    ]);
});

test("does not restore stock if stock deduction itself fails", async () => {
    const calls: string[] = [];
    const failure = new Error("stock deduction rejected");
    const effects = createSideEffects(calls, {
        deductStock: async () => {
            calls.push("deduct");
            throw failure;
        },
    });

    await assert.rejects(
        executeCheckoutSideEffects(effects, [{ supplierProductId: "product-1", quantity: 1 }], false),
        (error: unknown) => error === failure,
    );

    assert.deepEqual(calls, ["deduct", "cancel-order:Checkout failed: stock deduction error"]);
});

test("restores deducted stock and releases a voucher when reservation fails", async () => {
    const calls: string[] = [];
    const failure = new Error("voucher reservation rejected");
    const effects = createSideEffects(calls, {
        reserveVoucher: async () => {
            calls.push("reserve");
            throw failure;
        },
    });

    await assert.rejects(
        executeCheckoutSideEffects(effects, [{ supplierProductId: "product-1", quantity: 1 }], true),
        (error: unknown) => error === failure,
    );

    assert.deepEqual(calls, [
        "deduct",
        "reserve",
        "release-voucher",
        "restore-stock",
        "cancel-order:Checkout failed: voucher reservation error",
    ]);
});
