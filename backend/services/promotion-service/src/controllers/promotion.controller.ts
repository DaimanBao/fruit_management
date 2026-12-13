import {
    getTrustedUserContext,
    sendPaginated,
    sendSuccess,
    USER_ID_HEADER,
    USER_ROLE_HEADER,
} from "@fruit-management/shared";
import type { Request, Response } from "express";
import { z } from "zod";
import { promotionService } from "../services/promotion.service";
import {
    calculatePromotionsBody,
    createProductDiscountBody,
    createVoucherBody,
    previewVoucherBody,
    productDiscountListQuery,
    promotionIdParams,
    releaseVoucherBody,
    reserveVoucherBody,
    updateProductDiscountBody,
    updateVoucherBody,
    voucherListQuery,
} from "../validators/promotion.validator";

function optionalCustomerId(request: Request): string | undefined {
    const ids = request.headersDistinct[USER_ID_HEADER];
    const roles = request.headersDistinct[USER_ROLE_HEADER];
    if (ids?.length !== 1 || roles?.length !== 1 || roles[0] !== "CUSTOMER") return undefined;
    const result = z.uuid().safeParse(ids[0]);
    return result.success ? result.data.toLowerCase() : undefined;
}

export const promotionController = {
    async getActiveDiscount(_request: Request, response: Response) {
        sendSuccess(response, "Active product discount retrieved", await promotionService.getActiveDiscount());
    },

    async listPublicVouchers(request: Request, response: Response) {
        const query = voucherListQuery.parse(request.query);
        const result = await promotionService.listPublicVouchers(query, optionalCustomerId(request));
        sendPaginated(response, "Public vouchers retrieved", result.items, result.pagination);
    },

    async previewVoucher(request: Request, response: Response) {
        const input = previewVoucherBody.parse(request.body);
        const { userId } = getTrustedUserContext(response);
        sendSuccess(response, "Promotion preview calculated", await promotionService.previewVoucher(userId, input));
    },

    async listProductDiscounts(request: Request, response: Response) {
        const query = productDiscountListQuery.parse(request.query);
        const result = await promotionService.listProductDiscounts(query);
        sendPaginated(response, "Product discounts retrieved", result.items, result.pagination);
    },

    async getProductDiscount(request: Request, response: Response) {
        const { id } = promotionIdParams.parse(request.params);
        sendSuccess(response, "Product discount retrieved", await promotionService.getProductDiscount(id));
    },

    async createProductDiscount(request: Request, response: Response) {
        const input = createProductDiscountBody.parse(request.body);
        sendSuccess(response, "Product discount created", await promotionService.createProductDiscount(input), 201);
    },

    async updateProductDiscount(request: Request, response: Response) {
        const { id } = promotionIdParams.parse(request.params);
        const input = updateProductDiscountBody.parse(request.body);
        sendSuccess(response, "Product discount updated", await promotionService.updateProductDiscount(id, input));
    },

    async deleteProductDiscount(request: Request, response: Response) {
        const { id } = promotionIdParams.parse(request.params);
        await promotionService.deleteProductDiscount(id);
        sendSuccess(response, "Product discount deleted", null);
    },

    async restoreProductDiscount(request: Request, response: Response) {
        const { id } = promotionIdParams.parse(request.params);
        sendSuccess(response, "Product discount restored", await promotionService.restoreProductDiscount(id));
    },

    async listVouchers(request: Request, response: Response) {
        const query = voucherListQuery.parse(request.query);
        const result = await promotionService.listVouchers(query);
        sendPaginated(response, "Vouchers retrieved", result.items, result.pagination);
    },

    async getVoucher(request: Request, response: Response) {
        const { id } = promotionIdParams.parse(request.params);
        sendSuccess(response, "Voucher retrieved", await promotionService.getVoucher(id));
    },

    async createVoucher(request: Request, response: Response) {
        const input = createVoucherBody.parse(request.body);
        sendSuccess(response, "Voucher created", await promotionService.createVoucher(input), 201);
    },

    async updateVoucher(request: Request, response: Response) {
        const { id } = promotionIdParams.parse(request.params);
        const input = updateVoucherBody.parse(request.body);
        sendSuccess(response, "Voucher updated", await promotionService.updateVoucher(id, input));
    },

    async deleteVoucher(request: Request, response: Response) {
        const { id } = promotionIdParams.parse(request.params);
        await promotionService.deleteVoucher(id);
        sendSuccess(response, "Voucher deleted", null);
    },

    async restoreVoucher(request: Request, response: Response) {
        const { id } = promotionIdParams.parse(request.params);
        sendSuccess(response, "Voucher restored", await promotionService.restoreVoucher(id));
    },

    async calculatePromotions(request: Request, response: Response) {
        const input = calculatePromotionsBody.parse(request.body);
        sendSuccess(response, "Promotions calculated", await promotionService.calculatePromotions(input));
    },

    async reserveVoucher(request: Request, response: Response) {
        const input = reserveVoucherBody.parse(request.body);
        sendSuccess(response, "Voucher usage reserved", await promotionService.reserveVoucher(input), 201);
    },

    async releaseVoucher(request: Request, response: Response) {
        const input = releaseVoucherBody.parse(request.body);
        sendSuccess(response, "Voucher usage released", await promotionService.releaseVoucher(input));
    },
};
