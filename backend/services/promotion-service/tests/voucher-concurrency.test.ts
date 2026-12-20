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
    "concurrent voucher reservations enforce global and per-user limits",
    { skip: !runDatabaseConcurrencyTest },
    async (context: TestContext) => {
        const [{ default: prisma }, { promotionService }] = await Promise.all([
            import("../src/config/prisma"),
            import("../src/services/promotion.service"),
        ]);
        try {
            await prisma.$connect();
            await prisma.voucher.count();
        } catch (error) {
            if (isDatabaseUnavailable(error)) {
                context.skip("Configured PostgreSQL database or promotion schema is unavailable");
                return;
            }
            throw error;
        }

        try {
            async function assertLimitIsEnforced(
                usageLimit: number,
                perUserLimit: number,
                expectedErrorCode: string,
            ): Promise<void> {
                const now = new Date();
                const voucher = await prisma.voucher.create({
                    data: {
                        code: `RACE-${randomUUID()}`,
                        name: "Voucher race test",
                        discountAmount: 100,
                        minOrderAmount: 0,
                        usageLimit,
                        perUserLimit,
                        startAt: new Date(now.getTime() - 60_000),
                        endAt: new Date(now.getTime() + 60_000),
                    },
                });

                try {
                    const userId = randomUUID();
                    const results = await Promise.allSettled([
                        promotionService.reserveVoucher({
                            voucherId: voucher.id,
                            userId,
                            orderId: randomUUID(),
                            discountAmount: 100,
                        }),
                        promotionService.reserveVoucher({
                            voucherId: voucher.id,
                            userId,
                            orderId: randomUUID(),
                            discountAmount: 100,
                        }),
                    ]);
                    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
                    const rejectedResult = results.find((result) => result.status === "rejected");
                    assert.ok(rejectedResult && rejectedResult.status === "rejected");
                    assert.ok(rejectedResult.reason instanceof AppError);
                    assert.equal(rejectedResult.reason.errorCode, expectedErrorCode);
                    assert.equal(rejectedResult.reason.statusCode, 409);

                    const activeUsageCount = await prisma.voucherUsage.count({
                        where: { voucherId: voucher.id, status: "ACTIVE" },
                    });
                    assert.equal(activeUsageCount, 1);
                } finally {
                    await prisma.voucherUsage.deleteMany({ where: { voucherId: voucher.id } });
                    await prisma.voucher.delete({ where: { id: voucher.id } });
                }
            }

            await assertLimitIsEnforced(1, 5, "VOUCHER_USAGE_LIMIT_REACHED");
            await assertLimitIsEnforced(5, 1, "VOUCHER_USER_LIMIT_REACHED");
        } finally {
            await prisma.$disconnect();
        }
    },
);
