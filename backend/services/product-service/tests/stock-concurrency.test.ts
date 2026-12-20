import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { AppError } from "@fruit-management/shared";
import type { TestContext } from "node:test";

const runDatabaseConcurrencyTest = process.env.RUN_DATABASE_CONCURRENCY_TESTS === "true";

function isDatabaseUnavailable(error: unknown): boolean {
    return typeof error === "object"
        && error !== null
        && "code" in error
        && ["ECONNREFUSED", "P1001", "P2021"].includes(String(error.code));
}

test(
    "concurrent stock deductions never reduce inventory below zero",
    { skip: !runDatabaseConcurrencyTest },
    async (context: TestContext) => {
        const [{ default: prisma }, { productService }] = await Promise.all([
            import("../src/config/prisma"),
            import("../src/services/product.service"),
        ]);
        try {
            await prisma.$connect();
            await prisma.category.count();
        } catch (error) {
            if (isDatabaseUnavailable(error)) {
                context.skip("Configured PostgreSQL database or product schema is unavailable");
                return;
            }
            throw error;
        }

        const suffix = randomUUID();
        let categoryId: string | undefined;
        let unitId: string | undefined;
        let originId: string | undefined;
        let supplierId: string | undefined;
        let productId: string | undefined;
        let supplierProductId: string | undefined;

        try {
            const category = await prisma.category.create({ data: { name: `Stock race ${suffix}` } });
            categoryId = category.id;
            const unit = await prisma.unit.create({ data: { name: `race-${suffix}`, allowDecimal: true } });
            unitId = unit.id;
            const origin = await prisma.origin.create({ data: { name: `Stock race ${suffix}` } });
            originId = origin.id;
            const supplier = await prisma.supplier.create({
                data: {
                    code: `RACE-${suffix}`,
                    name: "Stock race supplier",
                    phone: "+84900000000",
                    address: "Test address",
                },
            });
            supplierId = supplier.id;
            const product = await prisma.product.create({
                data: { name: `Stock race ${suffix}`, categoryId, unitId },
            });
            productId = product.id;
            const supplierProduct = await prisma.supplierProduct.create({
                data: {
                    productId,
                    supplierId,
                    originId,
                    sku: `RACE-${suffix}`,
                    costPrice: 1,
                    price: 2,
                    images: { create: { imageUrl: "https://example.test/stock-race.png", isMain: true } },
                    inventory: { create: { stock: 5, minStock: 0, maxStock: 100 } },
                },
            });
            supplierProductId = supplierProduct.id;

            const results = await Promise.allSettled([
                productService.deductStock([{ supplierProductId, quantity: 4 }]),
                productService.deductStock([{ supplierProductId, quantity: 4 }]),
            ]);
            assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
            const rejectedResult = results.find((result) => result.status === "rejected");
            assert.ok(rejectedResult && rejectedResult.status === "rejected");
            assert.ok(rejectedResult.reason instanceof AppError);
            assert.equal(rejectedResult.reason.errorCode, "INSUFFICIENT_STOCK");
            assert.equal(rejectedResult.reason.statusCode, 409);

            const inventory = await prisma.inventory.findUniqueOrThrow({ where: { supplierProductId } });
            assert.equal(inventory.stock.toNumber(), 1);
        } finally {
            if (supplierProductId) {
                await prisma.inventory.deleteMany({ where: { supplierProductId } });
                await prisma.productImage.deleteMany({ where: { supplierProductId } });
                await prisma.supplierProduct.deleteMany({ where: { id: supplierProductId } });
            }
            if (productId) await prisma.product.deleteMany({ where: { id: productId } });
            if (supplierId) await prisma.supplier.deleteMany({ where: { id: supplierId } });
            if (originId) await prisma.origin.deleteMany({ where: { id: originId } });
            if (unitId) await prisma.unit.deleteMany({ where: { id: unitId } });
            if (categoryId) await prisma.category.deleteMany({ where: { id: categoryId } });
            await prisma.$disconnect();
        }
    },
);
