import { sendPaginated, sendSuccess } from "@fruit-management/shared";
import type { Request, Response } from "express";
import { managementAccountsService } from "../services/management-accounts.service";
import {
    accountListQuery,
    accountUserIdParams,
    createStaffBody,
    resetStaffPasswordBody,
    updateStaffBody,
} from "../validators/management-accounts.validator";

export const managementAccountsController = {
    async listStaff(request: Request, response: Response) {
        const query = accountListQuery.parse(request.query);
        const result = await managementAccountsService.listByRole("STAFF", query, response.locals.requestId);
        sendPaginated(response, "Staff accounts retrieved", result.data, result.pagination);
    },

    async createStaff(request: Request, response: Response) {
        const input = createStaffBody.parse(request.body);
        const created = await managementAccountsService.createStaff(input, response.locals.requestId);
        sendSuccess(response, "Staff account created", created, 201);
    },

    async updateStaff(request: Request, response: Response) {
        const { id } = accountUserIdParams.parse(request.params);
        const input = updateStaffBody.parse(request.body);
        const updated = await managementAccountsService.updateStaff(id, input, response.locals.requestId);
        sendSuccess(response, "Staff account updated", updated);
    },

    async resetStaffPassword(request: Request, response: Response) {
        const { id } = accountUserIdParams.parse(request.params);
        const { newPassword } = resetStaffPasswordBody.parse(request.body);
        await managementAccountsService.resetStaffPassword(id, newPassword);
        sendSuccess(response, "Staff password reset", null);
    },

    async banStaff(request: Request, response: Response) {
        const { id } = accountUserIdParams.parse(request.params);
        const updated = await managementAccountsService.setBanStatus(id, "STAFF", true, response.locals.requestId);
        sendSuccess(response, "Staff account banned", updated);
    },

    async unbanStaff(request: Request, response: Response) {
        const { id } = accountUserIdParams.parse(request.params);
        const updated = await managementAccountsService.setBanStatus(id, "STAFF", false, response.locals.requestId);
        sendSuccess(response, "Staff account unbanned", updated);
    },

    async deleteStaff(request: Request, response: Response) {
        const { id } = accountUserIdParams.parse(request.params);
        await managementAccountsService.deleteStaff(id);
        sendSuccess(response, "Staff account deleted", null);
    },

    async listCustomers(request: Request, response: Response) {
        const query = accountListQuery.parse(request.query);
        const result = await managementAccountsService.listByRole("CUSTOMER", query, response.locals.requestId);
        sendPaginated(response, "Customer accounts retrieved", result.data, result.pagination);
    },

    async banCustomer(request: Request, response: Response) {
        const { id } = accountUserIdParams.parse(request.params);
        const updated = await managementAccountsService.setBanStatus(id, "CUSTOMER", true, response.locals.requestId);
        sendSuccess(response, "Customer account banned", updated);
    },

    async unbanCustomer(request: Request, response: Response) {
        const { id } = accountUserIdParams.parse(request.params);
        const updated = await managementAccountsService.setBanStatus(id, "CUSTOMER", false, response.locals.requestId);
        sendSuccess(response, "Customer account unbanned", updated);
    },
};
