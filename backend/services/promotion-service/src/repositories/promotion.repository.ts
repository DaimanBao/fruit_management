import prisma from "../config/prisma";
import { Prisma } from "../generated/prisma/client";
import type {
    ProductDiscountListQuery,
    VoucherListQuery,
} from "../validators/promotion.validator";

const productDiscountInclude = {
    items: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
} satisfies Prisma.ProductDiscountInclude;

const recentVoucherUsagesInclude = {
    usages: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 20,
    },
} satisfies Prisma.VoucherInclude;

export type ProductDiscountRecord = Prisma.ProductDiscountGetPayload<{
    include: typeof productDiscountInclude;
}>;
export type VoucherWithRecentUsages = Prisma.VoucherGetPayload<{
    include: typeof recentVoucherUsagesInclude;
}>;

type Transaction = Prisma.TransactionClient;

function escapeContains(search: string): string {
    return search.replace(/[\\%_]/g, "\\$&");
}

function productDiscountWhere(query: ProductDiscountListQuery): Prisma.ProductDiscountWhereInput {
    const where: Prisma.ProductDiscountWhereInput = {};
    if (!query.includeDeleted) where.deletedAt = null;
    if (query.isActive !== undefined) where.isActive = query.isActive;
    if (query.search) {
        const search = escapeContains(query.search);
        where.OR = [
            { code: { contains: search, mode: "insensitive" } },
            { name: { contains: search, mode: "insensitive" } },
        ];
    }
    return where;
}

function voucherWhere(query: VoucherListQuery): Prisma.VoucherWhereInput {
    const where: Prisma.VoucherWhereInput = {};
    if (!query.includeDeleted) where.deletedAt = null;
    if (query.isActive !== undefined) where.isActive = query.isActive;
    if (query.search) {
        const search = escapeContains(query.search);
        where.OR = [
            { code: { contains: search, mode: "insensitive" } },
            { name: { contains: search, mode: "insensitive" } },
        ];
    }
    return where;
}

export const promotionRepository = {
    transaction: <Result>(callback: (transaction: Transaction) => Promise<Result>) => prisma.$transaction(callback),

    listProductDiscounts(query: ProductDiscountListQuery) {
        const where = productDiscountWhere(query);
        return prisma.$transaction([
            prisma.productDiscount.findMany({
                where,
                include: productDiscountInclude,
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                skip: (query.page - 1) * query.limit,
                take: query.limit,
            }),
            prisma.productDiscount.count({ where }),
        ]);
    },
    findProductDiscountById(id: string) {
        return prisma.productDiscount.findUnique({ where: { id }, include: productDiscountInclude });
    },
    findProductDiscountByCode(code: string) {
        return prisma.productDiscount.findFirst({
            where: { code: { equals: code, mode: "insensitive" } },
        });
    },
    findActiveProductDiscount(now: Date) {
        return prisma.productDiscount.findFirst({
            where: {
                isActive: true,
                deletedAt: null,
                startAt: { lte: now },
                endAt: { gt: now },
            },
            include: productDiscountInclude,
            orderBy: [{ startAt: "desc" }, { id: "asc" }],
        });
    },
    findOverlappingProductDiscount(
        transaction: Transaction,
        startAt: Date,
        endAt: Date,
        excludeId?: string,
    ) {
        return transaction.productDiscount.findFirst({
            where: {
                isActive: true,
                deletedAt: null,
                startAt: { lt: endAt },
                endAt: { gt: startAt },
                ...(excludeId ? { id: { not: excludeId } } : {}),
            },
            select: { id: true, code: true },
            orderBy: [{ startAt: "asc" }, { id: "asc" }],
        });
    },
    async lockProductDiscountCampaigns(transaction: Transaction): Promise<void> {
        await transaction.$queryRaw<{ locked: boolean }[]>`
            SELECT TRUE AS "locked"
            FROM (SELECT pg_advisory_xact_lock(7351928401::bigint)) AS "advisory_lock"`;
    },
    findProductDiscountInTransaction(transaction: Transaction, id: string) {
        return transaction.productDiscount.findUnique({ where: { id }, include: productDiscountInclude });
    },
    createProductDiscount(transaction: Transaction, data: Prisma.ProductDiscountUncheckedCreateInput) {
        return transaction.productDiscount.create({ data, include: productDiscountInclude });
    },
    createProductDiscountItems(
        transaction: Transaction,
        productDiscountId: string,
        supplierProductIds: string[],
    ) {
        return transaction.productDiscountItem.createMany({
            data: supplierProductIds.map((supplierProductId) => ({ productDiscountId, supplierProductId })),
        });
    },
    updateProductDiscount(
        transaction: Transaction,
        id: string,
        data: Prisma.ProductDiscountUncheckedUpdateInput,
    ) {
        return transaction.productDiscount.update({ where: { id }, data, include: productDiscountInclude });
    },
    replaceProductDiscountItems(
        transaction: Transaction,
        productDiscountId: string,
        supplierProductIds: string[],
    ) {
        return transaction.productDiscountItem.deleteMany({ where: { productDiscountId } }).then(async () => {
            if (supplierProductIds.length) {
                await transaction.productDiscountItem.createMany({
                    data: supplierProductIds.map((supplierProductId) => ({
                        productDiscountId,
                        supplierProductId,
                    })),
                });
            }
        });
    },
    softDeleteProductDiscount(transaction: Transaction, id: string, deletedAt: Date) {
        return transaction.productDiscount.update({
            where: { id },
            data: { isActive: false, deletedAt },
            include: productDiscountInclude,
        });
    },
    restoreProductDiscount(transaction: Transaction, id: string) {
        return transaction.productDiscount.update({
            where: { id },
            data: { isActive: true, deletedAt: null },
            include: productDiscountInclude,
        });
    },

    listManagementVouchers(query: VoucherListQuery) {
        const where = voucherWhere(query);
        return prisma.$transaction([
            prisma.voucher.findMany({
                where,
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                skip: (query.page - 1) * query.limit,
                take: query.limit,
            }),
            prisma.voucher.count({ where }),
        ]);
    },
    findVoucherById(id: string) {
        return prisma.voucher.findUnique({ where: { id }, include: recentVoucherUsagesInclude });
    },
    findVoucherByCode(code: string) {
        return prisma.voucher.findFirst({
            where: { code: { equals: code, mode: "insensitive" } },
        });
    },
    findVoucherForCalculation(code: string) {
        return prisma.voucher.findFirst({ where: { code: { equals: code, mode: "insensitive" } } });
    },
    listPublicVouchers(now: Date) {
        return prisma.voucher.findMany({
            where: {
                isActive: true,
                deletedAt: null,
                startAt: { lte: now },
                endAt: { gt: now },
            },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        });
    },
    countActiveVoucherUsages(voucherId: string, userId?: string) {
        return prisma.voucherUsage.count({
            where: {
                voucherId,
                status: "ACTIVE",
                ...(userId ? { userId } : {}),
            },
        });
    },
    countActiveVoucherUsagesByVoucherIds(voucherIds: string[], userId?: string) {
        if (!voucherIds.length) return Promise.resolve(new Map<string, number>());
        return prisma.voucherUsage.groupBy({
            by: ["voucherId"],
            where: {
                voucherId: { in: voucherIds },
                status: "ACTIVE",
                ...(userId ? { userId } : {}),
            },
            _count: { _all: true },
        }).then((groups) => new Map(groups.map((group) => [group.voucherId, group._count._all])));
    },
    lockVoucher(transaction: Transaction, voucherId: string) {
        return transaction.$queryRaw<{ id: string }[]>`
            SELECT "id" FROM "Voucher" WHERE "id" = ${voucherId}::uuid FOR UPDATE`;
    },
    async lockVoucherReservationForOrder(transaction: Transaction, orderId: string): Promise<void> {
        await transaction.$queryRaw<{ locked: boolean }[]>`
            SELECT TRUE AS "locked"
            FROM (SELECT pg_advisory_xact_lock(hashtextextended(${orderId}, 731))) AS "advisory_lock"`;
    },
    findVoucherInTransaction(transaction: Transaction, voucherId: string) {
        return transaction.voucher.findUnique({ where: { id: voucherId } });
    },
    updateVoucherInTransaction(
        transaction: Transaction,
        voucherId: string,
        data: Prisma.VoucherUncheckedUpdateInput,
    ) {
        return transaction.voucher.update({ where: { id: voucherId }, data });
    },
    restoreVoucherInTransaction(transaction: Transaction, voucherId: string) {
        return transaction.voucher.update({
            where: { id: voucherId },
            data: { isActive: true, deletedAt: null },
        });
    },
    findActiveVoucherUsageForOrder(transaction: Transaction, orderId: string) {
        return transaction.voucherUsage.findFirst({
            where: { orderId, status: "ACTIVE" },
            select: { voucherId: true },
        });
    },
    findVoucherUsageForOrder(transaction: Transaction, voucherId: string, orderId: string) {
        return transaction.voucherUsage.findUnique({
            where: { voucherId_orderId: { voucherId, orderId } },
        });
    },
    countActiveVoucherUsagesInTransaction(transaction: Transaction, voucherId: string, userId?: string) {
        return transaction.voucherUsage.count({
            where: {
                voucherId,
                status: "ACTIVE",
                ...(userId ? { userId } : {}),
            },
        });
    },
    createVoucherUsage(
        transaction: Transaction,
        data: Prisma.VoucherUsageUncheckedCreateInput,
    ) {
        return transaction.voucherUsage.create({ data });
    },
    listActiveVoucherUsagesForOrder(transaction: Transaction, orderId: string, voucherId?: string) {
        return transaction.voucherUsage.findMany({
            where: {
                orderId,
                status: "ACTIVE",
                ...(voucherId ? { voucherId } : {}),
            },
            select: { voucherId: true },
            distinct: ["voucherId"],
            orderBy: { voucherId: "asc" },
        });
    },
    releaseVoucherUsages(transaction: Transaction, orderId: string, voucherId: string | undefined, releasedAt: Date) {
        return transaction.voucherUsage.updateMany({
            where: {
                orderId,
                status: "ACTIVE",
                ...(voucherId ? { voucherId } : {}),
            },
            data: { status: "RELEASED", releasedAt },
        });
    },
    createVoucher(data: Prisma.VoucherUncheckedCreateInput) {
        return prisma.voucher.create({ data });
    },
    softDeleteVoucher(id: string, deletedAt: Date) {
        return prisma.voucher.updateMany({
            where: { id, deletedAt: null },
            data: { isActive: false, deletedAt },
        });
    },
};
