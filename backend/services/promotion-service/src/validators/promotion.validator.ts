import { z } from "zod";

const uuid = z.uuid().transform((value) => value.toLowerCase());
const name = z.string().trim().min(1).max(150);
const description = z.string().trim().max(1000).nullable().optional();
const code = z.string().trim().min(1).max(50).transform((value) => value.toUpperCase());
const dateTime = z.iso.datetime({ offset: true }).transform((value) => new Date(value));
const nonNegativeMoney = z.number().finite().nonnegative()
    .refine((value) => Number(value.toFixed(2)) === value, "Must have at most 2 decimal places");
const positiveMoney = nonNegativeMoney.refine((value) => value > 0);
const discountPercent = z.number().finite().gt(0).max(100)
    .refine((value) => Number(value.toFixed(2)) === value, "Must have at most 2 decimal places");
const quantity = z.number().finite().positive()
    .refine((value) => Number(value.toFixed(3)) === value, "Must have at most 3 decimal places");
const positiveIntegerQuery = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.int().positive());
const pageFields = {
    page: positiveIntegerQuery.default(1),
    limit: positiveIntegerQuery.pipe(z.int().max(100)).default(20),
};
const uniqueSupplierProductIds = z.array(uuid).refine(
    (ids) => new Set(ids).size === ids.length,
    "Supplier product IDs must be unique",
);

function hasValidDateRange(startAt: Date, endAt: Date): boolean {
    return startAt < endAt;
}

function validateCreateDiscountDates(
    input: { startAt: Date; endAt: Date },
    context: z.RefinementCtx,
): void {
    if (!hasValidDateRange(input.startAt, input.endAt)) {
        context.addIssue({ code: "custom", path: ["endAt"], message: "endAt must be later than startAt" });
    }
}

const productDiscountFields = {
    name,
    description,
    discountPercent,
    supplierProductIds: uniqueSupplierProductIds.optional(),
    startAt: dateTime,
    endAt: dateTime,
};

export const promotionIdParams = z.strictObject({ id: uuid });

export const productDiscountListQuery = z.strictObject({
    ...pageFields,
    search: z.string().trim().max(150).optional(),
    isActive: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
    includeDeleted: z.enum(["true", "false"]).transform((value) => value === "true").default(false),
}).refine(({ page, limit }) => Number.isSafeInteger((page - 1) * limit));

export const voucherListQuery = productDiscountListQuery;

export const createProductDiscountBody = z.strictObject({
    code,
    ...productDiscountFields,
    applyToAll: z.boolean().default(false),
    isActive: z.boolean().default(true),
}).superRefine((input, context) => {
    validateCreateDiscountDates(input, context);
    if (!input.applyToAll && !input.supplierProductIds?.length) {
        context.addIssue({
            code: "custom",
            path: ["supplierProductIds"],
            message: "At least one supplier product is required when applyToAll is false",
        });
    }
    if (input.applyToAll && input.supplierProductIds?.length) {
        context.addIssue({
            code: "custom",
            path: ["supplierProductIds"],
            message: "Supplier product IDs must be omitted when applyToAll is true",
        });
    }
});

export const updateProductDiscountBody = z.strictObject({
    name: name.optional(),
    description,
    discountPercent: discountPercent.optional(),
    applyToAll: z.boolean().optional(),
    supplierProductIds: uniqueSupplierProductIds.optional(),
    startAt: dateTime.optional(),
    endAt: dateTime.optional(),
    isActive: z.boolean().optional(),
}).refine((input) => Object.keys(input).length > 0)
    .refine(({ startAt, endAt }) => startAt === undefined || endAt === undefined || startAt < endAt, {
        path: ["endAt"],
        message: "endAt must be later than startAt",
    })
    .refine(({ applyToAll, supplierProductIds }) =>
        applyToAll !== true || supplierProductIds === undefined || supplierProductIds.length === 0, {
        path: ["supplierProductIds"],
        message: "Supplier product IDs must be omitted when applyToAll is true",
    });

const voucherFields = {
    name,
    description,
    discountAmount: positiveMoney,
    usageLimit: z.int().positive(),
    startAt: dateTime,
    endAt: dateTime,
};

export const createVoucherBody = z.strictObject({
    code,
    ...voucherFields,
    minOrderAmount: nonNegativeMoney.default(0),
    perUserLimit: z.int().positive().default(1),
    isActive: z.boolean().default(true),
}).superRefine((input, context) => {
    validateCreateDiscountDates(input, context);
    if (input.perUserLimit > input.usageLimit) {
        context.addIssue({
            code: "custom",
            path: ["perUserLimit"],
            message: "perUserLimit must not exceed usageLimit",
        });
    }
});

export const updateVoucherBody = z.strictObject({
    name: name.optional(),
    description,
    discountAmount: positiveMoney.optional(),
    minOrderAmount: nonNegativeMoney.optional(),
    usageLimit: z.int().positive().optional(),
    perUserLimit: z.int().positive().optional(),
    startAt: dateTime.optional(),
    endAt: dateTime.optional(),
    isActive: z.boolean().optional(),
}).refine((input) => Object.keys(input).length > 0)
    .refine(({ startAt, endAt }) => startAt === undefined || endAt === undefined || startAt < endAt, {
        path: ["endAt"],
        message: "endAt must be later than startAt",
    })
    .refine(({ usageLimit, perUserLimit }) =>
        usageLimit === undefined || perUserLimit === undefined || perUserLimit <= usageLimit, {
        path: ["perUserLimit"],
        message: "perUserLimit must not exceed usageLimit",
    });

const calculationItem = z.strictObject({
    supplierProductId: uuid,
    unitPrice: positiveMoney,
    quantity,
});

const calculationFields = {
    voucherCode: code.optional(),
    items: z.array(calculationItem).min(1),
};

export const previewVoucherBody = z.strictObject(calculationFields);
export const calculatePromotionsBody = z.strictObject({
    ...calculationFields,
    userId: uuid,
});

export const reserveVoucherBody = z.strictObject({
    voucherId: uuid,
    userId: uuid,
    orderId: uuid,
    discountAmount: positiveMoney,
});

export const releaseVoucherBody = z.strictObject({
    orderId: uuid,
    voucherId: uuid.optional(),
});

export type ProductDiscountListQuery = z.output<typeof productDiscountListQuery>;
export type VoucherListQuery = z.output<typeof voucherListQuery>;
export type CreateProductDiscountInput = z.output<typeof createProductDiscountBody>;
export type UpdateProductDiscountInput = z.output<typeof updateProductDiscountBody>;
export type CreateVoucherInput = z.output<typeof createVoucherBody>;
export type UpdateVoucherInput = z.output<typeof updateVoucherBody>;
export type CalculationItemInput = z.output<typeof calculationItem>;
export type PreviewVoucherInput = z.output<typeof previewVoucherBody>;
export type CalculatePromotionsInput = z.output<typeof calculatePromotionsBody>;
export type ReserveVoucherInput = z.output<typeof reserveVoucherBody>;
export type ReleaseVoucherInput = z.output<typeof releaseVoucherBody>;
