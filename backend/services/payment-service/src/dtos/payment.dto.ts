import type { Payment, PaymentTransaction } from "../generated/prisma/client";

export function toPaymentDto(payment: Payment) {
    return {
        id: payment.id,
        orderId: payment.orderId,
        method: payment.method,
        status: payment.status,
        amount: payment.amount.toNumber(),
        currency: payment.currency,
        createdAt: payment.createdAt,
        updatedAt: payment.updatedAt,
        expiresAt: payment.expiresAt,
        paidAt: payment.paidAt,
        cancelledAt: payment.cancelledAt,
        refundedAt: payment.refundedAt,
    };
}

export function toPaymentTransactionDto(transaction: PaymentTransaction) {
    return {
        id: transaction.id,
        paymentId: transaction.paymentId,
        type: transaction.type,
        status: transaction.status,
        amount: transaction.amount.toNumber(),
        providerTransactionId: transaction.providerTransactionId,
        failureReason: transaction.failureReason,
        processedBy: transaction.processedBy,
        createdAt: transaction.createdAt,
        updatedAt: transaction.updatedAt,
        processedAt: transaction.processedAt,
    };
}

export function toPaymentWithTransactionsDto(
    payment: Payment & { transactions: PaymentTransaction[] },
) {
    return {
        ...toPaymentDto(payment),
        transactions: payment.transactions.map(toPaymentTransactionDto),
    };
}
