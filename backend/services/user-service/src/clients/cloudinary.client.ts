import { AppError } from "@fruit-management/shared";
import { v2 as cloudinary, type UploadApiResponse } from "cloudinary";
import { randomUUID } from "node:crypto";
import { env } from "../config/env";
import type { AvatarFormat } from "../validators/avatar.validator";

const avatarNamespace = "fruit-management/users/avatars";
const assetNamePattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const deliveryPath = /^v[1-9][0-9]*\/(.+)\.(jpg|png|webp)$/;
const cloudinaryOptions = {
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    upload_prefix: "https://api.cloudinary.com",
    resource_type: "image",
    type: "upload",
    timeout: 10_000,
} as const;

function userAssetPrefix(userId: string): string {
    return [avatarNamespace, userId, ""].join("/");
}

function isOwnedPublicId(userId: string, publicId: string): boolean {
    const prefix = userAssetPrefix(userId);
    return publicId.startsWith(prefix) && assetNamePattern.test(publicId.slice(prefix.length));
}

export function createAvatarPublicId(userId: string): string {
    return userAssetPrefix(userId) + randomUUID();
}

export function managedAvatarPublicId(userId: string, image: string | null): string | undefined {
    if (!image || !cloudinaryOptions.cloud_name || image.length > 500) return;

    const prefix = "https://res.cloudinary.com/" + cloudinaryOptions.cloud_name + "/image/upload/";
    if (!image.startsWith(prefix)) return;

    // Accept only canonical original delivery URLs for this user and cloud.
    const match = deliveryPath.exec(image.slice(prefix.length));
    if (match && isOwnedPublicId(userId, match[1]) && !/[\s?#]/.test(image)) return match[1];
}

export function imageUploadFailed(): AppError {
    return new AppError(502, "IMAGE_UPLOAD_FAILED", "Avatar upload failed");
}

export function uploadAvatar(image: Buffer, format: AvatarFormat, publicId: string): Promise<UploadApiResponse> {
    if (!cloudinaryOptions.cloud_name) throw imageUploadFailed();

    return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream({
            ...cloudinaryOptions,
            public_id: publicId,
            overwrite: false,
            allowed_formats: [format],
            disable_promises: true,
        }, (error, result) => {
            if (error?.http_code === 400 && /^(invalid image file|unsupported image format)\b/i.test(error.message)) {
                reject(new AppError(400, "INVALID_IMAGE_FORMAT", "Avatar image could not be decoded"));
            } else if (error || !result) {
                reject(imageUploadFailed());
            } else {
                resolve(result);
            }
        });
        stream.once("error", () => reject(imageUploadFailed()));
        stream.end(image);
    });
}

export async function destroyAvatar(userId: string, publicId: string): Promise<void> {
    if (!cloudinaryOptions.cloud_name || !isOwnedPublicId(userId, publicId)) {
        throw new Error("Invalid managed avatar asset");
    }
    const options = { ...cloudinaryOptions, invalidate: true };
    const result: unknown = await cloudinary.uploader.destroy(publicId, options);
    if (typeof result !== "object" || result === null || !("result" in result) ||
        (result.result !== "ok" && result.result !== "not found")) {
        throw new Error("Avatar cleanup failed");
    }
}
