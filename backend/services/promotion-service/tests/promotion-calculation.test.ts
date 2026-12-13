import assert from "node:assert/strict";
import test from "node:test";
import { calculateProductLineDiscount } from "../src/utils/promotion-calculation";

test("rounds product discounts to the nearest whole VND", () => {
    assert.deepEqual(calculateProductLineDiscount(100, 1, 0.5), {
        originalLineAmount: 100,
        discountAmount: 1,
        finalLineAmount: 99,
    });
});

test("calculates discounts from the complete line amount", () => {
    assert.deepEqual(calculateProductLineDiscount(125.5, 2, 10), {
        originalLineAmount: 251,
        discountAmount: 25,
        finalLineAmount: 226,
    });
});
