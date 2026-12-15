import { z } from "zod";

const uuid = z.uuid().transform((id) => id.toLowerCase());
export const idempotencyKeyHeader = z.string()
    .min(8)
    .max(128)
    .regex(/^[A-Za-z0-9._:-]+$/);
const positiveInteger = z.string().regex(/^[0-9]+$/).transform(Number).pipe(z.int().positive());
const pageFields = {
    page: positiveInteger.default(1),
    limit: positiveInteger.pipe(z.int().max(100)).default(20),
};
const quantity = z.number().finite().positive().refine((value) => Number(value.toFixed(3)) === value);
const customerName = z.string().trim().min(1).max(150);
const customerPhone = z.string().trim().min(1).max(20);
const shippingAddress = z.string().trim().min(1).max(255);
const cancelReason = z.string().trim().min(1).max(500);

export const cartItemIdParams = z.strictObject({ itemId: uuid });
export const orderIdParams = z.strictObject({ id: uuid });

export const addCartItemBody = z.strictObject({
    supplierProductId: uuid,
    quantity,
});

export const updateCartItemBody = z.strictObject({ quantity });

export const checkoutBody = z.strictObject({
    cartItemIds: z.array(uuid).min(1).refine((ids) => new Set(ids).size === ids.length),
    paymentMethod: z.enum(["COD", "STRIPE"]),
    voucherCode: z.string().trim().min(1).max(50).optional(),
    customerName: customerName.optional(),
    customerPhone: customerPhone.optional(),
    shippingAddress: shippingAddress.optional(),
    note: z.string().trim().max(500).nullable().optional(),
});

export const customerOrderListQuery = z.strictObject({
    ...pageFields,
    status: z.enum(["PENDING", "CONFIRMED", "SHIPPING", "COMPLETED", "CANCELLED"]).optional(),
}).refine(({ page, limit }) => Number.isSafeInteger((page - 1) * limit));

export const managementOrderListQuery = z.strictObject({
    ...pageFields,
    status: z.enum(["PENDING", "CONFIRMED", "SHIPPING", "COMPLETED", "CANCELLED"]).optional(),
    search: z.string().trim().max(150).optional(),
    userId: uuid.optional(),
}).refine(({ page, limit }) => Number.isSafeInteger((page - 1) * limit));

export const customerCancelOrderBody = z.strictObject({
    cancelReason: cancelReason.optional(),
});

export const managementCancelOrderBody = z.strictObject({ cancelReason });

export type AddCartItemInput = z.output<typeof addCartItemBody>;
export type CheckoutInput = z.output<typeof checkoutBody>;
export type CustomerOrderListQuery = z.output<typeof customerOrderListQuery>;
export type ManagementOrderListQuery = z.output<typeof managementOrderListQuery>;
