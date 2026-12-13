import { AppError } from "@fruit-management/shared";
import { createHash } from "node:crypto";
import { Prisma } from "../generated/prisma/client";
import { assertOrderBelongsToUser } from "../clients/order.client";
import { paymentRepository, type PaymentWithTransactions } from "../repositories/payment.repository";
import {
    assertCodCanBeConfirmed,
    assertIdempotentTransaction,
    assertStripePaymentCanBeCompleted,
    getOnlinePaymentResult,
    resolveCancellationAction,
    resolveRefundAction,
} from "../utils/payment-state";
import type {
    CreatePaymentInput,
    PaymentListQuery,
    ProviderCallbackInput,
    SimulatedPaymentInput,
} from "../validators/payment.validator";

export const paymentService = {
    async createPayment(input: CreatePaymentInput) {
        return withUniqueConflictHandling(() => paymentRepository.transaction(async (transaction) => {
            await paymentRepository.lockOrder(transaction, input.orderId);
            const existing = await paymentRepository.findByOrderId(transaction, input.orderId);
            const amount = new Prisma.Decimal(input.amount);

            if (existing) {
                if (!samePaymentRequest(existing, input, amount)) {
                    throw new AppError(409, "PAYMENT_ALREADY_EXISTS", "A different payment already exists for this order");
                }
                return { payment: existing, created: false };
            }

            const payment = await paymentRepository.createPayment(transaction, {
                orderId: input.orderId,
                method: input.method,
                amount,
                currency: input.currency,
                expiresAt: input.method === "STRIPE" ? new Date(Date.now() + 30 * 60 * 1000) : null,
                ...(input.method === "STRIPE"
                    ? {
                        transactions: {
                            create: {
                                type: "PAYMENT",
                                status: "PENDING",
                                amount,
                                idempotencyKey: `payment:init:${input.orderId}`,
                            },
                        },
                    }
                    : {}),
            });

            return { payment, created: true };
        }));
    },

    async getByOrderId(orderId: string) {
        return getPaymentByOrderId(orderId);
    },

    async getClientPayment(orderId: string, userId: string) {
        await assertOrderBelongsToUser(orderId, userId);
        return getPaymentByOrderId(orderId);
    },

    async list(query: PaymentListQuery) {
        return paymentRepository.list(query);
    },

    async getById(id: string) {
        const payment = await paymentRepository.getById(id);
        if (!payment) {
            throw paymentNotFound();
        }
        return payment;
    },

    async confirmCod(id: string, processedBy: string) {
        return withUniqueConflictHandling(() => paymentRepository.transaction(async (transaction) => {
            const payment = await lockAndGetPaymentById(transaction, id);
            const idempotencyKey = `payment:${id}:cod-confirmation`;
            const existingTransaction = await paymentRepository.findByIdempotencyKey(transaction, idempotencyKey);
            if (existingTransaction) {
                assertIdempotentTransaction(existingTransaction, {
                    paymentId: payment.id,
                    type: "PAYMENT",
                    status: "SUCCESS",
                });
                return payment;
            }

            assertCodCanBeConfirmed(payment);
            const processedAt = new Date();
            await paymentRepository.updatePayment(transaction, id, { status: "PAID", paidAt: processedAt });
            await paymentRepository.createTransaction(transaction, {
                paymentId: id,
                type: "PAYMENT",
                status: "SUCCESS",
                amount: payment.amount,
                idempotencyKey,
                processedBy,
                processedAt,
            });
            return requirePayment(await paymentRepository.findById(transaction, id));
        }));
    },

    async cancelByOrderId(orderId: string) {
        return withUniqueConflictHandling(() => paymentRepository.transaction(async (transaction) => {
            await paymentRepository.lockOrder(transaction, orderId);
            await paymentRepository.lockPaymentByOrderId(transaction, orderId);
            const payment = await paymentRepository.findByOrderId(transaction, orderId);
            if (!payment) {
                throw paymentNotFound();
            }

            const action = resolveCancellationAction(payment);
            if (action === "NOOP") {
                return payment;
            }

            if (action === "CANCEL") {
                const cancelledAt = new Date();
                const pendingPayment = payment.transactions.find(
                    (item) => item.type === "PAYMENT" && item.status === "PENDING",
                );
                if (pendingPayment) {
                    await paymentRepository.updateTransaction(transaction, pendingPayment.id, {
                        status: "CANCELLED",
                        failureReason: "Payment was cancelled",
                        processedAt: cancelledAt,
                    });
                }
                return paymentRepository.updatePayment(transaction, payment.id, {
                    status: "CANCELLED",
                    cancelledAt,
                });
            }

            const idempotencyKey = `payment:${payment.id}:cancel-refund`;
            const existingTransaction = await paymentRepository.findByIdempotencyKey(transaction, idempotencyKey);
            if (existingTransaction) {
                assertIdempotentTransaction(existingTransaction, {
                    paymentId: payment.id,
                    type: "REFUND",
                    status: "PENDING",
                });
                return payment;
            }

            await paymentRepository.updatePayment(transaction, payment.id, { status: "REFUND_PENDING" });
            await paymentRepository.createTransaction(transaction, {
                paymentId: payment.id,
                type: "REFUND",
                status: "PENDING",
                amount: payment.amount,
                idempotencyKey,
            });
            return requirePayment(await paymentRepository.findById(transaction, payment.id));
        }));
    },

    async simulatePayment(orderId: string, userId: string, input: SimulatedPaymentInput) {
        await assertOrderBelongsToUser(orderId, userId);
        return applyOnlineOutcome(orderId, input.outcome, input.providerTransactionId, "SIMULATION");
    },

    async processProviderCallback(input: ProviderCallbackInput) {
        return withUniqueConflictHandling(() => paymentRepository.transaction(async (transaction) => {
            await paymentRepository.lockPaymentByOrderId(transaction, input.orderId);
            const payment = await paymentRepository.findByOrderId(transaction, input.orderId);
            if (!payment) {
                throw paymentNotFound();
            }

            const result = getOnlinePaymentResult(input.outcome);
            const existingProviderTransaction = await paymentRepository.findByProviderTransactionId(
                transaction,
                input.providerTransactionId,
            );
            if (existingProviderTransaction) {
                assertExistingProviderTransaction(
                    existingProviderTransaction,
                    payment.id,
                    result.transactionStatus,
                );
                return payment;
            }

            assertStripePaymentCanBeCompleted(payment);
            return completeStripePayment(
                transaction,
                payment,
                input.outcome,
                input.providerTransactionId,
                "PROVIDER_CALLBACK",
            );
        }));
    },

    async confirmRefund(id: string, processedBy: string) {
        return withUniqueConflictHandling(() => paymentRepository.transaction(async (transaction) => {
            const payment = await lockAndGetPaymentById(transaction, id);
            const action = resolveRefundAction(payment);
            if (action === "NOOP") {
                return payment;
            }

            const processedAt = new Date();
            const pendingRefund = payment.transactions.find(
                (item) => item.type === "REFUND" && item.status === "PENDING",
            );

            if (pendingRefund) {
                await paymentRepository.updateTransaction(transaction, pendingRefund.id, {
                    status: "SUCCESS",
                    processedBy,
                    processedAt,
                });
            } else {
                await paymentRepository.createTransaction(transaction, {
                    paymentId: id,
                    type: "REFUND",
                    status: "SUCCESS",
                    amount: payment.amount,
                    idempotencyKey: `payment:${id}:refund-confirmation`,
                    processedBy,
                    processedAt,
                });
            }

            await paymentRepository.updatePayment(transaction, id, {
                status: "REFUNDED",
                refundedAt: processedAt,
            });
            return requirePayment(await paymentRepository.findById(transaction, id));
        }));
    },
};

async function applyOnlineOutcome(
    orderId: string,
    outcome: SimulatedPaymentInput["outcome"],
    providerTransactionId: string | undefined,
    source: "SIMULATION",
) {
    return withUniqueConflictHandling(() => paymentRepository.transaction(async (transaction) => {
        await paymentRepository.lockPaymentByOrderId(transaction, orderId);
        const payment = await paymentRepository.findByOrderId(transaction, orderId);
        if (!payment) {
            throw paymentNotFound();
        }

        const result = getOnlinePaymentResult(outcome);
        const idempotencyKey = getOutcomeIdempotencyKey(payment.id, source, outcome, providerTransactionId);
        const existingByKey = await paymentRepository.findByIdempotencyKey(transaction, idempotencyKey);
        if (existingByKey) {
            assertIdempotentTransaction(existingByKey, {
                paymentId: payment.id,
                type: "PAYMENT",
                status: result.transactionStatus,
            });
            return payment;
        }

        if (providerTransactionId) {
            const existingProviderTransaction = await paymentRepository.findByProviderTransactionId(
                transaction,
                providerTransactionId,
            );
            if (existingProviderTransaction) {
                assertExistingProviderTransaction(
                    existingProviderTransaction,
                    payment.id,
                    result.transactionStatus,
                );
                return payment;
            }
        }

        assertStripePaymentCanBeCompleted(payment);
        return completeStripePayment(transaction, payment, outcome, providerTransactionId, source);
    }));
}

async function completeStripePayment(
    transaction: Prisma.TransactionClient,
    payment: PaymentWithTransactions,
    outcome: SimulatedPaymentInput["outcome"],
    providerTransactionId: string | undefined,
    source: "SIMULATION" | "PROVIDER_CALLBACK",
) {
    const result = getOnlinePaymentResult(outcome);
    const processedAt = new Date();
    const idempotencyKey = getOutcomeIdempotencyKey(payment.id, source, outcome, providerTransactionId);
    const pendingPaymentTransaction = payment.transactions.find(
        (item) => item.type === "PAYMENT" && item.status === "PENDING",
    );

    if (pendingPaymentTransaction) {
        await paymentRepository.updateTransaction(transaction, pendingPaymentTransaction.id, {
            status: result.transactionStatus,
            idempotencyKey,
            providerTransactionId: providerTransactionId ?? null,
            failureReason: outcome === "FAILED" ? "Payment was declined" : null,
            processedAt,
        });
    } else {
        await paymentRepository.createTransaction(transaction, {
            paymentId: payment.id,
            type: "PAYMENT",
            status: result.transactionStatus,
            amount: payment.amount,
            idempotencyKey,
            providerTransactionId,
            failureReason: outcome === "FAILED" ? "Payment was declined" : null,
            processedAt,
        });
    }

    await paymentRepository.updatePayment(transaction, payment.id, {
        status: result.paymentStatus,
        paidAt: outcome === "SUCCESS" ? processedAt : null,
    });

    return requirePayment(await paymentRepository.findById(transaction, payment.id));
}

async function lockAndGetPaymentById(transaction: Prisma.TransactionClient, id: string) {
    await paymentRepository.lockPaymentById(transaction, id);
    const payment = await paymentRepository.findById(transaction, id);
    if (!payment) {
        throw paymentNotFound();
    }
    return payment;
}

function getOutcomeIdempotencyKey(
    paymentId: string,
    source: "SIMULATION" | "PROVIDER_CALLBACK",
    outcome: SimulatedPaymentInput["outcome"],
    providerTransactionId: string | undefined,
) {
    if (providerTransactionId) {
        const digest = createHash("sha256").update(providerTransactionId).digest("hex");
        return `payment:${paymentId}:provider:${digest}`;
    }
    return `payment:${paymentId}:${source.toLowerCase()}:${outcome.toLowerCase()}`;
}

function samePaymentRequest(
    existing: PaymentWithTransactions,
    input: CreatePaymentInput,
    amount: Prisma.Decimal,
): boolean {
    return existing.method === input.method &&
        existing.currency === input.currency &&
        existing.amount.equals(amount);
}

function assertExistingProviderTransaction(
    existing: { paymentId: string; type: string; status: string },
    paymentId: string,
    status: string,
): void {
    if (existing.paymentId !== paymentId || existing.type !== "PAYMENT" || existing.status !== status) {
        throw new AppError(409, "PROVIDER_TRANSACTION_CONFLICT", "Provider transaction was already used");
    }
}

function requirePayment(payment: PaymentWithTransactions | null): PaymentWithTransactions {
    if (!payment) {
        throw paymentNotFound();
    }
    return payment;
}

async function getPaymentByOrderId(orderId: string): Promise<PaymentWithTransactions> {
    const payment = await paymentRepository.getByOrderId(orderId);
    if (!payment) {
        throw paymentNotFound();
    }
    return payment;
}

function paymentNotFound(): AppError {
    return new AppError(404, "PAYMENT_NOT_FOUND", "Payment not found");
}

async function withUniqueConflictHandling<Result>(operation: () => Promise<Result>): Promise<Result> {
    try {
        return await operation();
    } catch (error) {
        if (isUniqueConstraintError(error)) {
            throw new AppError(409, "PAYMENT_TRANSACTION_CONFLICT", "Payment transaction conflicts with an existing operation");
        }
        throw error;
    }
}

function isUniqueConstraintError(error: unknown): boolean {
    return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
