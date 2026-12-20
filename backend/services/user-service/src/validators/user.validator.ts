import { displayNameSchema, phoneSchema, trimmedProfileText } from "@fruit-management/shared";
import { z } from "zod";

const userId = z.uuid().transform((id) => id.toLowerCase());
const address = trimmedProfileText.refine((value) => [...value].length <= 255).nullable();
const email = z.string().trim().toLowerCase().max(150).pipe(z.email());
const positiveInteger = z.string().regex(/^[0-9]+$/).transform(Number).pipe(z.int().positive());

export const userIdParams = z.strictObject({ id: userId });
export const userByEmailQuery = z.strictObject({ email });
export const createUserBody = z.strictObject({
    id: userId,
    displayName: displayNameSchema,
    phone: phoneSchema.nullable().optional(),
    email: email.nullable().optional(),
});
export const profileUpdateBody = z.strictObject({
    displayName: displayNameSchema.optional(),
    phone: phoneSchema.nullable().optional(),
    address: address.optional(),
}).refine(
    (profile) => profile.displayName !== undefined || profile.phone !== undefined || profile.address !== undefined,
);
export const verifiedPhoneBody = z.strictObject({ phone: phoneSchema });
export const verifiedEmailBody = z.strictObject({ email });
export const emptyWriteBody = z.strictObject({}).optional();

export const userListQuery = z.strictObject({
    page: positiveInteger.default(1),
    limit: positiveInteger.pipe(z.int().max(100)).default(20),
    search: trimmedProfileText.optional(),
}).refine(({ page, limit }) => Number.isSafeInteger((page - 1) * limit));

export const batchUserIdsBody = z.strictObject({
    ids: z.array(userId).max(200),
});

export const serviceProfileUpdateBody = z.strictObject({
    displayName: displayNameSchema.optional(),
    phone: phoneSchema.nullable().optional(),
    email: email.nullable().optional(),
    address: address.optional(),
}).refine(
    (profile) => profile.displayName !== undefined
        || profile.phone !== undefined
        || profile.email !== undefined
        || profile.address !== undefined,
);

export type UserListQuery = z.output<typeof userListQuery>;
export type CreateUserInput = z.output<typeof createUserBody>;
export type ProfileUpdateInput = z.output<typeof profileUpdateBody>;
export type ServiceProfileUpdateInput = z.output<typeof serviceProfileUpdateBody>;