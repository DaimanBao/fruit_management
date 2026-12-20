import { getTrustedUserContext, sendPaginated, sendSuccess } from "@fruit-management/shared";
import type { Request, Response } from "express";
import { toPaymentDto, toPaymentWithTransactionsDto } from "../dtos/payment.dto";
import { paymentService } from "../services/payment.service";
import {
    createPaymentBody,
    orderIdParams,
    paymentIdParams,
    paymentListQuery,
    providerCallbackBody,
    simulatedPaymentBody,
    verifyStripeBody,
} from "../validators/payment.validator";

export const paymentController = {
    async create(request: Request, response: Response) {
        const input = createPaymentBody.parse(request.body);
        const result = await paymentService.createPayment(input);
        sendSuccess(
            response,
            result.created ? "Payment created" : "Payment already exists",
            toPaymentWithTransactionsDto(result.payment),
            result.created ? 201 : 200,
        );
    },

    async getServiceByOrder(request: Request, response: Response) {
        const { orderId } = orderIdParams.parse(request.params);
        sendSuccess(
            response,
            "Payment retrieved",
            toPaymentWithTransactionsDto(await paymentService.getByOrderId(orderId)),
        );
    },

    async cancelByOrder(request: Request, response: Response) {
        const { orderId } = orderIdParams.parse(request.params);
        sendSuccess(
            response,
            "Payment cancellation processed",
            toPaymentWithTransactionsDto(await paymentService.cancelByOrderId(orderId)),
        );
    },

    async providerCallback(request: Request, response: Response) {
        const input = providerCallbackBody.parse(request.body);
        sendSuccess(
            response,
            "Provider payment result processed",
            toPaymentWithTransactionsDto(await paymentService.processProviderCallback(input)),
        );
    },

    async getClientByOrder(request: Request, response: Response) {
        const { orderId } = orderIdParams.parse(request.params);
        const { userId } = getTrustedUserContext(response);
        sendSuccess(
            response,
            "Payment retrieved",
            toPaymentDto(await paymentService.getClientPayment(orderId, userId)),
        );
    },

    async simulatePay(request: Request, response: Response) {
        const { orderId } = orderIdParams.parse(request.params);
        const input = simulatedPaymentBody.parse(request.body);
        const { userId } = getTrustedUserContext(response);
        sendSuccess(
            response,
            "Payment simulation processed",
            toPaymentDto(await paymentService.simulatePayment(orderId, userId, input)),
        );
    },

    async createStripeCheckout(request: Request, response: Response) {
        const { orderId } = orderIdParams.parse(request.params);
        const { userId } = getTrustedUserContext(response);
        sendSuccess(
            response,
            "Stripe checkout session created",
            await paymentService.createStripeCheckout(orderId, userId),
        );
    },

    async verifyStripeCheckout(request: Request, response: Response) {
        const { orderId } = orderIdParams.parse(request.params);
        const { sessionId } = verifyStripeBody.parse(request.body);
        const { userId } = getTrustedUserContext(response);
        sendSuccess(
            response,
            "Stripe payment verified",
            toPaymentDto(await paymentService.verifyStripeCheckout(orderId, userId, sessionId)),
        );
    },

    async list(request: Request, response: Response) {
        const query = paymentListQuery.parse(request.query);
        const result = await paymentService.list(query);
        sendPaginated(
            response,
            "Payments retrieved",
            result.payments.map(toPaymentDto),
            result.pagination,
        );
    },

    async getById(request: Request, response: Response) {
        const { id } = paymentIdParams.parse(request.params);
        sendSuccess(
            response,
            "Payment retrieved",
            toPaymentWithTransactionsDto(await paymentService.getById(id)),
        );
    },

    async confirmCod(request: Request, response: Response) {
        const { id } = paymentIdParams.parse(request.params);
        const { userId } = getTrustedUserContext(response);
        sendSuccess(
            response,
            "COD payment confirmed",
            toPaymentWithTransactionsDto(await paymentService.confirmCod(id, userId)),
        );
    },

    async confirmRefund(request: Request, response: Response) {
        const { id } = paymentIdParams.parse(request.params);
        const { userId } = getTrustedUserContext(response);
        sendSuccess(
            response,
            "Refund confirmed",
            toPaymentWithTransactionsDto(await paymentService.confirmRefund(id, userId)),
        );
    },
};
