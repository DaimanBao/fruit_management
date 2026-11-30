import { AppError, getTrustedUserContext, sendSuccess } from "@fruit-management/shared";
import type { Request, Response } from "express";
import { avatarService } from "../services/avatar.service";
import { userService } from "../services/user.service";
import {
    createUserBody, emptyWriteBody, profileUpdateBody, userByEmailQuery, userIdParams, userListQuery, verifiedEmailBody,
    verifiedPhoneBody,
} from "../validators/user.validator";

export const userController = {
    async getProfile(_request: Request, response: Response) {
        const { userId } = getTrustedUserContext(response);
        sendSuccess(response, "User profile retrieved", await userService.getById(userId));
    },

    async updateProfile(request: Request, response: Response) {
        const { userId } = getTrustedUserContext(response);
        const profile = profileUpdateBody.parse(request.body);
        sendSuccess(response, "User profile updated", await userService.updateProfile(userId, profile));
    },

    async replaceAvatar(request: Request, response: Response) {
        const { userId } = getTrustedUserContext(response);
        if (!request.file) throw new AppError(400, "VALIDATION_ERROR", "Expected exactly one avatar file");
        const user = await avatarService.replace(userId, request.file.buffer, response.locals.requestId);
        sendSuccess(response, "Avatar updated", user);
    },

    async removeAvatar(request: Request, response: Response) {
        const { userId } = getTrustedUserContext(response);
        emptyWriteBody.parse(request.body);
        const user = await avatarService.remove(userId, response.locals.requestId);
        sendSuccess(response, "Avatar removed", user);
    },

    listForManagement(request: Request) {
        userListQuery.parse(request.query);
        throw customerScopeUnavailable();
    },

    getForManagement(request: Request) {
        userIdParams.parse(request.params);
        throw customerScopeUnavailable();
    },

    async create(request: Request, response: Response) {
        const input = createUserBody.parse(request.body);
        sendSuccess(response, "User created", await userService.create(input), 201);
    },

    async getById(request: Request, response: Response) {
        const { id } = userIdParams.parse(request.params);
        sendSuccess(response, "User retrieved", await userService.getById(id));
    },

    async getByEmail(request: Request, response: Response) {
        const { email } = userByEmailQuery.parse(request.query);
        sendSuccess(response, "User retrieved", await userService.getByEmail(email));
    },

    async updatePhone(request: Request, response: Response) {
        const { id } = userIdParams.parse(request.params);
        const { phone } = verifiedPhoneBody.parse(request.body);
        sendSuccess(response, "User phone updated", await userService.updateVerifiedPhone(id, phone));
    },

    async updateEmail(request: Request, response: Response) {
        const { id } = userIdParams.parse(request.params);
        const { email } = verifiedEmailBody.parse(request.body);
        sendSuccess(response, "User email updated", await userService.updateVerifiedEmail(id, email));
    },

    async removeEmail(request: Request, response: Response) {
        const { id } = userIdParams.parse(request.params);
        emptyWriteBody.parse(request.body);
        sendSuccess(response, "User email removed", await userService.removeEmail(id));
    },
};

function customerScopeUnavailable(): AppError {
    // The caller's role does not prove which profiles belong to customers.
    return new AppError(403, "FORBIDDEN", "Customer profile scope is unavailable");
}
