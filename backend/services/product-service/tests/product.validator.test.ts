import assert from "node:assert/strict";
import test from "node:test";
import { stockItemsBody, updateInventoryBody } from "../src/validators/product.validator";

test("inventory thresholds accept zero stock and reject invalid ranges", () => {
    assert.equal(updateInventoryBody.safeParse({ stock: 0, minStock: 0, maxStock: 1000 }).success, true);
    assert.equal(updateInventoryBody.safeParse({ stock: 1, minStock: 5, maxStock: 4 }).success, false);
    assert.equal(updateInventoryBody.safeParse({ stock: 0, minStock: 0, maxStock: 0 }).success, false);
});

test("stock operations require positive quantities with at most three decimal places", () => {
    const supplierProductId = "9a735202-d1c5-4c28-9c75-6d3ac62367be";

    assert.equal(stockItemsBody.safeParse({
        items: [{ supplierProductId, quantity: 0.125 }],
    }).success, true);
    assert.equal(stockItemsBody.safeParse({
        items: [{ supplierProductId, quantity: 0 }],
    }).success, false);
    assert.equal(stockItemsBody.safeParse({
        items: [{ supplierProductId, quantity: 0.0001 }],
    }).success, false);
});
