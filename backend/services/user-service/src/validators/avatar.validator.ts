import { AppError } from "@fruit-management/shared";

export type AvatarFormat = "jpg" | "png" | "webp";

const pngSignature = Buffer.from("89504e470d0a1a0a", "hex");
const pngEnd = Buffer.from("0000000049454e44ae426082", "hex");
const jpegEnd = Buffer.from("ffd9", "hex");

function hasPngData(image: Buffer): boolean {
    if (image.length < 45 || !image.subarray(0, 8).equals(pngSignature) ||
        image.readUInt32BE(8) !== 13 || image.toString("latin1", 12, 16) !== "IHDR" ||
        image.readUInt32BE(16) === 0 || image.readUInt32BE(20) === 0 ||
        !image.subarray(-12).equals(pngEnd)) {
        return false;
    }

    const end = image.length - 12;
    let hasImageData = false;
    let offset = 33;
    while (offset + 12 <= end) {
        const size = image.readUInt32BE(offset);
        if (size > end - offset - 12) return false;
        if (size > 0 && image.toString("latin1", offset + 4, offset + 8) === "IDAT") {
            hasImageData = true;
        }
        offset += 12 + size;
    }
    return offset === end && hasImageData;
}

export function detectAvatarFormat(image: Buffer): AvatarFormat {
    if (hasPngData(image)) return "png";

    if (image.length >= 5 && image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff &&
        image.subarray(-2).equals(jpegEnd)) {
        return "jpg";
    }

    if (image.length >= 20 && image.toString("latin1", 0, 4) === "RIFF" &&
        image.readUInt32LE(4) === image.length - 8 && image.toString("latin1", 8, 12) === "WEBP" &&
        ["VP8 ", "VP8L", "VP8X"].includes(image.toString("latin1", 12, 16))) {
        return "webp";
    }

    throw new AppError(400, "INVALID_IMAGE_FORMAT", "Avatar must be a valid JPEG, PNG, or WebP image");
}
