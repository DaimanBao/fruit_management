import { createPagination } from "@fruit-management/shared";
import { Prisma } from "../generated/prisma/client";
import type { PaymentListQuery } from "../validators/payment.validator";
import prisma from "../config/prisma";

const paymentWithTransactions = {
    transactions: { orderBy: { createdAt: "desc" as const } },
};

export type PaymentWithTransactions = Prisma.PaymentGetPayload<{
    include: typeof paymentWithTransactions;
}>;

export const paymentRepository = {
    transaction<Result>(operation: (transaction: Prisma.TransactionClient) => Promise<Result>) {
        return prisma.$transaction(operation);
    },

    async lockOrder(transaction: Prisma.TransactionClient, orderId: string): Promise<void> {
        await transaction.$queryRaw<{ locked: boolean }[]>(
            Prisma.sql`
                SELECT TRUE AS "locked"
                FROM (SELECT pg_advisory_xact_lock(hashtext(${orderId})::bigint)) AS "advisory_lock"`,
        );
    },

    async lockPaymentById(transaction: Prisma.TransactionClient, id: string): Promise<void> {
        await transaction.$queryRaw(
            Prisma.sql`SELECT "id" FROM "Payment" WHERE "id" = ${id}::uuid FOR UPDATE`,
        );
    },

    async lockPaymentByOrderId(transaction: Prisma.TransactionClient, orderId: string): Promise<void> {
        await transaction.$queryRaw(
            Prisma.sql`SELECT "id" FROM "Payment" WHERE "orderId" = ${orderId}::uuid FOR UPDATE`,
        );
    },

    findByOrderId(transaction: Prisma.TransactionClient, orderId: string) {
        return transaction.payment.findUnique({
            where: { orderId },
            include: paymentWithTransactions,
        });
    },

    findById(transaction: Prisma.TransactionClient, id: string) {
        return transaction.payment.findUnique({
            where: { id },
            include: paymentWithTransactions,
        });
    },

    findByIdempotencyKey(transaction: Prisma.TransactionClient, idempotencyKey: string) {
        return transaction.paymentTransaction.findUnique({
            where: { idempotencyKey },
        });
    },

    findByProviderTransactionId(transaction: Prisma.TransactionClient, providerTransactionId: string) {
        return transaction.paymentTransaction.findUnique({
            where: { providerTransactionId },
        });
    },

    createPayment(transaction: Prisma.TransactionClient, data: Prisma.PaymentCreateInput) {
        return transaction.payment.create({
            data,
            include: paymentWithTransactions,
        });
    },

    createTransaction(transaction: Prisma.TransactionClient, data: Prisma.PaymentTransactionUncheckedCreateInput) {
        return transaction.paymentTransaction.create({ data });
    },

    updatePayment(
        transaction: Prisma.TransactionClient,
        id: string,
        data: Prisma.PaymentUpdateInput,
    ) {
        return transaction.payment.update({
            where: { id },
            data,
            include: paymentWithTransactions,
        });
    },

    updateTransaction(
        transaction: Prisma.TransactionClient,
        id: string,
        data: Prisma.PaymentTransactionUpdateInput,
    ) {
        return transaction.paymentTransaction.update({ where: { id }, data });
    },

    async list(query: PaymentListQuery) {
        const where: Prisma.PaymentWhereInput = {
            status: query.status,
            method: query.method,
            orderId: query.orderId,
        };
        const skip = (query.page - 1) * query.limit;

        const [payments, totalItems] = await prisma.$transaction([
            prisma.payment.findMany({
                where,
                orderBy: { createdAt: "desc" },
                skip,
                take: query.limit,
            }),
            prisma.payment.count({ where }),
        ]);

        return {
            payments,
            pagination: createPagination(query.page, query.limit, totalItems),
        };
    },

    getById(id: string) {
        return prisma.payment.findUnique({
            where: { id },
            include: paymentWithTransactions,
        });
    },

    getByOrderId(orderId: string) {
        return prisma.payment.findUnique({
            where: { orderId },
            include: paymentWithTransactions,
        });
    },
};
