import { AppError } from "@fruit-management/shared";
import type { RequestHandler } from "express";
import multer from "multer";

const parseAvatar = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0, parts: 1 },
}).single("avatar");

export const receiveAvatar: RequestHandler = (request, response, next) => {
    if (!request.is("multipart/form-data")) {
        next(new AppError(400, "VALIDATION_ERROR", "Expected a multipart avatar upload"));
        return;
    }

    parseAvatar(request, response, (error?: unknown) => {
        if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
            next(new AppError(413, "IMAGE_TOO_LARGE", "Avatar must be at most 5 MiB"));
            return;
        }
        if (error) {
            next(new AppError(400, "VALIDATION_ERROR", "Expected exactly one avatar file"));
            return;
        }
        next();
    });
};
