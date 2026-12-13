const assert = require("node:assert/strict");

const gatewayUrl = process.env.API_GATEWAY_URL || "http://localhost:3000";
const customerUsername = "customer01";
const demoPassword = "Fruit@123456";
const smokeProductSku = "DEV-KIWI-GOLD";
const smokeVoucherCode = "WELCOME20K";

async function request(path, { method = "GET", token, body, expectEnvelope = true } = {}) {
    const response = await fetch(new URL(path, gatewayUrl), {
        method,
        headers: {
            ...(token ? { authorization: `Bearer ${token}` } : {}),
            ...(body ? { "content-type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(20_000),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
        throw new Error(`${method} ${path} returned HTTP ${response.status} (${payload?.errorCode || "UNKNOWN_ERROR"})`);
    }
    if (!payload || (expectEnvelope && payload.success !== true)) {
        throw new Error(`${method} ${path} returned an invalid success envelope`);
    }
    return payload;
}

async function main() {
    const health = await request("/health/services", { expectEnvelope: false });
    assert.equal(health.status, "ok", "All upstream services must be healthy");
    for (const service of ["auth", "user", "product", "order", "payment", "promotion"]) {
        assert.equal(health.services?.[service], "ok", `${service} service must be healthy`);
    }
    console.log("PASS: Gateway health reports all six services as ok.");

    const productList = await request("/api/client/products");
    const product = productList.data?.find((item) => item.sku === smokeProductSku);
    assert.ok(product, `Seeded product ${smokeProductSku} must be listed`);

    const voucherList = await request("/api/client/promotions/vouchers");
    assert.ok(voucherList.data?.some((voucher) => voucher.code === smokeVoucherCode), "Seeded voucher must be listed");
    console.log("PASS: Public products and seeded voucher are available.");

    const login = await request("/api/client/auth/login", {
        method: "POST",
        body: { username: customerUsername, password: demoPassword },
    });
    const accessToken = login.data?.accessToken;
    assert.equal(typeof accessToken, "string", "Customer login must return an access token");

    const productDetails = await request(`/api/client/products/${product.id}`);
    const stockBefore = Number(productDetails.data?.inventory?.stock);
    assert.ok(Number.isFinite(stockBefore) && stockBefore >= 1, "Smoke product must have at least one unit in stock");

    const cartResponse = await request("/api/client/cart", { token: accessToken });
    let cartItem = cartResponse.data?.items?.find((item) => item.supplierProductId === product.id);
    if (!cartItem) {
        const added = await request("/api/client/cart/items", {
            method: "POST",
            token: accessToken,
            body: { supplierProductId: product.id, quantity: 1 },
        });
        cartItem = added.data;
    } else if (Number(cartItem.quantity) !== 1) {
        const updated = await request(`/api/client/cart/items/${cartItem.id}`, {
            method: "PATCH",
            token: accessToken,
            body: { quantity: 1 },
        });
        cartItem = updated.data;
    }
    assert.equal(typeof cartItem?.id, "string", "Cart item must be available for checkout");

    const preview = await request("/api/client/promotions/vouchers/preview", {
        method: "POST",
        token: accessToken,
        body: {
            voucherCode: smokeVoucherCode,
            items: [{
                supplierProductId: product.id,
                unitPrice: Number(product.price),
                quantity: 1,
            }],
        },
    });
    assert.equal(preview.data?.voucher?.voucherCode, smokeVoucherCode, "Voucher preview must apply the seeded voucher");
    assert.ok(Number(preview.data?.voucherDiscountAmount) > 0, "Voucher preview must return a positive discount");

    const checkout = await request("/api/client/orders/checkout", {
        method: "POST",
        token: accessToken,
        body: {
            cartItemIds: [cartItem.id],
            paymentMethod: "COD",
            voucherCode: smokeVoucherCode,
        },
    });
    assert.equal(checkout.data?.status, "PENDING", "COD checkout must create a pending order");
    const orderDetails = await request(`/api/client/orders/${checkout.data.id}`, { token: accessToken });
    assert.equal(orderDetails.data?.status, "PENDING", "Persisted customer order must remain pending");

    const updatedProduct = await request(`/api/client/products/${product.id}`);
    const stockAfter = Number(updatedProduct.data?.inventory?.stock);
    assert.equal(stockAfter, stockBefore - 1, "Checkout must deduct one unit from inventory");
    console.log(`PASS: Customer checkout created pending order ${checkout.data.orderCode} and deducted one unit.`);
}

main().catch((error) => {
    const code = error && typeof error === "object" && "cause" in error ? error.cause?.code : undefined;
    console.error(error instanceof Error ? error.message : "E2E smoke test failed.");
    if (code) console.error(`Network error code: ${code}`);
    process.exitCode = 1;
});
