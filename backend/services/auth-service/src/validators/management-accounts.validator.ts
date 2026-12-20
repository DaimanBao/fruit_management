import { displayNameSchema, phoneSchema, trimmedProfileText } from "@fruit-management/shared";
import { z } from "zod";

const userId = z.uuid().transform((id) => id.toLowerCase());
const username = z.string().trim().min(3).max(30).regex(/^[A-Za-z0-9_]+$/).toLowerCase();
const password = z.string().refine((value) => {
    const length = [...value].length;
    return length >= 8 && length <= 128;
});
const email = z.string().trim().toLowerCase().max(150).pipe(z.email());
const address = trimmedProfileText.refine((value) => [...value].length <= 255).nullable();
const positiveInteger = z.string().regex(/^[0-9]+$/).transform(Number).pipe(z.int().positive());

export const accountUserIdParams = z.strictObject({ id: userId });

export const accountListQuery = z.strictObject({
    page: positiveInteger.default(1),
    limit: positiveInteger.pipe(z.int().max(100)).default(20),
    search: trimmedProfileText.optional(),
}).refine(({ page, limit }) => Number.isSafeInteger((page - 1) * limit));

export const createStaffBody = z.strictObject({
    username,
    password,
    fullName: displayNameSchema,
    phone: phoneSchema.nullable().optional(),
    email: email.nullable().optional(),
});

export const updateStaffBody = z.strictObject({
    fullName: displayNameSchema.optional(),
    phone: phoneSchema.nullable().optional(),
    email: email.nullable().optional(),
    address: address.optional(),
}).refine(
    (body) => body.fullName !== undefined
        || body.phone !== undefined
        || body.email !== undefined
        || body.address !== undefined,
);

export const resetStaffPasswordBody = z.strictObject({
    newPassword: password,
});

export type AccountListQuery = z.output<typeof accountListQuery>;
export type CreateStaffInput = z.output<typeof createStaffBody>;
export type UpdateStaffInput = z.output<typeof updateStaffBody>;
