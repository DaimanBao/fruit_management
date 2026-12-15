import { AppError, getTrustedUserContext, sendPaginated, sendSuccess } from "@fruit-management/shared";
import type { Request, Response } from "express";
import { orderService } from "../services/order.service";
import {
    addCartItemBody,
    cartItemIdParams,
    checkoutBody,
    customerCancelOrderBody,
    customerOrderListQuery,
    idempotencyKeyHeader,
    managementCancelOrderBody,
    managementOrderListQuery,
    orderIdParams,
    updateCartItemBody,
} from "../validators/order.validator";

function getRequestId(response: Response): string {
    return response.locals.requestId as string;
}

function getIdempotencyKey(request: Request): string | undefined {
    const values = request.headersDistinct["idempotency-key"];
    if (!values) return undefined;
    if (values.length !== 1) {
        throw new AppError(400, "VALIDATION_ERROR", "Idempotency-Key must be sent exactly once");
    }
    return idempotencyKeyHeader.parse(values[0]);
}

export const orderController = {
    async getCart(_request: Request, response: Response) {
        const { userId } = getTrustedUserContext(response);
        sendSuccess(response, "Cart retrieved", await orderService.getCart(userId, getRequestId(response)));
    },

    async addCartItem(request: Request, response: Response) {
        const { userId } = getTrustedUserContext(response);
        const input = addCartItemBody.parse(request.body);
        sendSuccess(response, "Cart item added", await orderService.addCartItem(userId, input, getRequestId(response)));
    },

    async updateCartItem(request: Request, response: Response) {
        const { userId } = getTrustedUserContext(response);
        const { itemId } = cartItemIdParams.parse(request.params);
        const { quantity } = updateCartItemBody.parse(request.body);
        sendSuccess(
            response,
            "Cart item updated",
            await orderService.updateCartItem(userId, itemId, quantity, getRequestId(response)),
        );
    },

    async removeCartItem(request: Request, response: Response) {
        const { userId } = getTrustedUserContext(response);
        const { itemId } = cartItemIdParams.parse(request.params);
        await orderService.removeCartItem(userId, itemId);
        sendSuccess(response, "Cart item removed", null);
    },

    async clearCart(_request: Request, response: Response) {
        const { userId } = getTrustedUserContext(response);
        await orderService.clearCart(userId);
        sendSuccess(response, "Cart cleared", null);
    },

    async checkout(request: Request, response: Response) {
        const { userId } = getTrustedUserContext(response);
        const input = checkoutBody.parse(request.body);
        const order = await orderService.checkoutWithIdempotency(
            userId,
            input,
            getRequestId(response),
            getIdempotencyKey(request),
        );
        sendSuccess(response, "Order created", order, 201);
    },

    async listCustomerOrders(request: Request, response: Response) {
        const { userId } = getTrustedUserContext(response);
        const query = customerOrderListQuery.parse(request.query);
        const result = await orderService.listCustomerOrders(userId, query);
        sendPaginated(response, "Orders retrieved", result.items, result.pagination);
    },

    async getCustomerOrder(request: Request, response: Response) {
        const { userId } = getTrustedUserContext(response);
        const { id } = orderIdParams.parse(request.params);
        sendSuccess(
            response,
            "Order retrieved",
            await orderService.getCustomerOrder(id, userId, getRequestId(response)),
        );
    },

    async cancelCustomerOrder(request: Request, response: Response) {
        const context = getTrustedUserContext(response);
        const { id } = orderIdParams.parse(request.params);
        const { cancelReason } = customerCancelOrderBody.parse(request.body);
        sendSuccess(
            response,
            "Order cancelled",
            await orderService.cancelOrder(
                id,
                { userId: context.userId, role: "CUSTOMER" },
                cancelReason,
                getRequestId(response),
            ),
        );
    },

    async listManagementOrders(request: Request, response: Response) {
        const query = managementOrderListQuery.parse(request.query);
        const result = await orderService.listManagementOrders(query);
        sendPaginated(response, "Orders retrieved", result.items, result.pagination);
    },

    async getManagementOrder(request: Request, response: Response) {
        const { id } = orderIdParams.parse(request.params);
        sendSuccess(
            response,
            "Order retrieved",
            await orderService.getManagementOrder(id, getRequestId(response)),
        );
    },

    async confirmOrder(request: Request, response: Response) {
        const { id } = orderIdParams.parse(request.params);
        sendSuccess(response, "Order confirmed", await orderService.confirmOrder(id, getRequestId(response)));
    },

    async shipOrder(request: Request, response: Response) {
        const { id } = orderIdParams.parse(request.params);
        sendSuccess(response, "Order shipped", await orderService.shipOrder(id));
    },

    async completeOrder(request: Request, response: Response) {
        const { id } = orderIdParams.parse(request.params);
        sendSuccess(response, "Order completed", await orderService.completeOrder(id, getRequestId(response)));
    },

    async cancelManagementOrder(request: Request, response: Response) {
        const context = getTrustedUserContext(response);
        if (context.role !== "STAFF" && context.role !== "ADMIN") {
            throw new AppError(403, "FORBIDDEN", "Management access is required");
        }
        const { id } = orderIdParams.parse(request.params);
        const { cancelReason } = managementCancelOrderBody.parse(request.body);
        sendSuccess(
            response,
            "Order cancelled",
            await orderService.cancelOrder(
                id,
                { userId: context.userId, role: context.role },
                cancelReason,
                getRequestId(response),
            ),
        );
    },

    async getServiceOrder(request: Request, response: Response) {
        const { id } = orderIdParams.parse(request.params);
        sendSuccess(response, "Order retrieved", await orderService.getServiceOrder(id));
    },
};
