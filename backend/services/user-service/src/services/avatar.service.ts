import { AppError } from "@fruit-management/shared";
import {
    createAvatarPublicId, destroyAvatar, imageUploadFailed, managedAvatarPublicId, uploadAvatar,
} from "../clients/cloudinary.client";
import { logger } from "../config/logger";
import { toUserResponse } from "../dtos/user.dto";
import { userRepository } from "../repositories/user.repository";
import { detectAvatarFormat } from "../validators/avatar.validator";
import { userNotFound } from "./user.service";

async function cleanupAsset(userId: string, publicId: string, requestId?: string) {
    try {
        await destroyAvatar(userId, publicId);
    } catch {
        logger.warn({ requestId }, "Managed avatar cleanup failed");
    }
}

async function cleanupPreviousImage(userId: string, image: string | null, requestId?: string) {
    const publicId = managedAvatarPublicId(userId, image);
    if (publicId) await cleanupAsset(userId, publicId, requestId);
}

async function cleanupFailedReplacement(userId: string, image: string, publicId: string, requestId?: string) {
    try {
        // A failed transaction response may mean the commit acknowledgement was lost.
        if (await userRepository.findCommittedImage(userId) === image) return;
    } catch {
        logger.warn({ requestId }, "Avatar persistence outcome is unknown; asset retained");
        return;
    }
    await cleanupAsset(userId, publicId, requestId);
}

export const avatarService = {
    async replace(userId: string, file: Buffer, requestId?: string) {
        if (!await userRepository.findById(userId)) throw userNotFound();
        const format = detectAvatarFormat(file);
        const publicId = createAvatarPublicId(userId);
        let upload;
        try {
            upload = await uploadAvatar(file, format, publicId);
        } catch (error) {
            if (error instanceof AppError && error.errorCode === "INVALID_IMAGE_FORMAT") throw error;
            logger.warn({ requestId }, "Avatar provider upload failed");
            throw imageUploadFailed();
        }

        if (upload.existing === true || upload.public_id !== publicId) {
            logger.warn({ requestId }, "Avatar provider returned an unexpected asset");
            throw imageUploadFailed();
        }
        if (typeof upload.secure_url !== "string" || upload.format !== format ||
            upload.resource_type !== "image" || upload.type !== "upload" ||
            !Number.isSafeInteger(upload.width) || upload.width < 1 ||
            !Number.isSafeInteger(upload.height) || upload.height < 1 ||
            !upload.secure_url.endsWith("." + format) ||
            managedAvatarPublicId(userId, upload.secure_url) !== publicId) {
            await cleanupAsset(userId, publicId, requestId);
            throw imageUploadFailed();
        }

        let replacement;
        try {
            replacement = await userRepository.replaceImage(userId, upload.secure_url);
        } catch (error) {
            await cleanupFailedReplacement(userId, upload.secure_url, publicId, requestId);
            throw error;
        }
        if (!replacement) {
            await cleanupAsset(userId, publicId, requestId);
            throw userNotFound();
        }
        await cleanupPreviousImage(userId, replacement.previousImage, requestId);
        return toUserResponse(replacement.user);
    },

    async remove(userId: string, requestId?: string) {
        const removal = await userRepository.replaceImage(userId, null);
        if (!removal) throw userNotFound();
        await cleanupPreviousImage(userId, removal.previousImage, requestId);
        return toUserResponse(removal.user);
    },
};
