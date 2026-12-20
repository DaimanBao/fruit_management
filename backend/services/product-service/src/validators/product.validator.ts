import { z } from "zod";

const uuid = z.uuid().transform((id) => id.toLowerCase());
const name = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
const positiveInteger = z.string().regex(/^[0-9]+$/).transform(Number).pipe(z.int().positive());
const money = z.number().finite().refine((value) => Number(value.toFixed(2)) === value);
const pageFields = {
    page: positiveInteger.default(1),
    limit: positiveInteger.pipe(z.int().max(100)).default(20),
};
const quantity = z.number().finite().min(0).refine((value) => Number(value.toFixed(3)) === value);
const positiveQuantity = quantity.refine((value) => value > 0);

export const productIdParams = z.strictObject({ id: uuid });
export const supplierProductIdParams = z.strictObject({ id: uuid });
export const productImageParams = z.strictObject({ id: uuid, imageId: uuid });

export const clientProductListQuery = z.strictObject({
    ...pageFields,
    search: z.string().trim().optional(),
    categoryId: uuid.optional(),
    supplierId: uuid.optional(),
    originId: uuid.optional(),
}).refine(({ page, limit }) => Number.isSafeInteger((page - 1) * limit));

export const supplierProductListQuery = z.strictObject({
    ...pageFields,
    search: z.string().trim().optional(),
    productId: uuid.optional(),
    supplierId: uuid.optional(),
}).refine(({ page, limit }) => Number.isSafeInteger((page - 1) * limit));

export const createCategoryBody = z.strictObject({ name: name(150) });
export const updateCategoryBody = createCategoryBody.partial().extend({ isActive: z.boolean().optional() })
    .refine((input) => Object.keys(input).length > 0);

export const createUnitBody = z.strictObject({
    name: name(50),
    allowDecimal: z.boolean().optional().default(false),
});
export const updateUnitBody = createUnitBody.partial()
    .refine((input) => Object.keys(input).length > 0);

export const createOriginBody = z.strictObject({ name: name(100) });
export const updateOriginBody = createOriginBody.partial().extend({ isActive: z.boolean().optional() })
    .refine((input) => Object.keys(input).length > 0);

export const createSupplierBody = z.strictObject({
    code: name(50),
    name: name(150),
    contactName: optionalText(100),
    phone: z.string().trim().min(1).max(20),
    email: z.email().max(150).nullable().optional(),
    address: z.string().trim().min(1).max(255),
});
export const updateSupplierBody = z.strictObject({
    name: name(150).optional(),
    contactName: optionalText(100),
    phone: z.string().trim().min(1).max(20).optional(),
    email: z.email().max(150).nullable().optional(),
    address: z.string().trim().min(1).max(255).optional(),
    isActive: z.boolean().optional(),
}).refine((input) => Object.keys(input).length > 0);

export const createProductBody = z.strictObject({
    name: name(200),
    categoryId: uuid,
    unitId: uuid,
    isActive: z.boolean().optional().default(true),
});
export const updateProductBody = z.strictObject({
    name: name(200).optional(),
    categoryId: uuid.optional(),
    unitId: uuid.optional(),
    isActive: z.boolean().optional(),
}).refine((input) => Object.keys(input).length > 0);

const inventoryThresholds = {
    minStock: quantity.optional(),
    maxStock: quantity.optional(),
};

export const createSupplierProductBody = z.strictObject({
    productId: uuid,
    supplierId: uuid,
    originId: uuid,
    sku: name(50).optional(),
    description: optionalText(1000),
    costPrice: money.nonnegative(),
    price: money.positive(),
    isActive: z.boolean().optional().default(true),
    imageUrl: z.url().max(500).optional(),
    initialStock: quantity.optional(),
    ...inventoryThresholds,
}).refine(({ initialStock = 0, minStock = 0, maxStock = 1000 }) => maxStock > 0 && minStock <= maxStock);

export const updateSupplierProductBody = z.strictObject({
    originId: uuid.optional(),
    description: optionalText(1000),
    costPrice: money.nonnegative().optional(),
    price: money.positive().optional(),
    isActive: z.boolean().optional(),
}).refine((input) => Object.keys(input).length > 0);

export const createProductImageBody = z.strictObject({
    imageUrl: z.url().max(500),
    isMain: z.boolean().optional().default(false),
});

export const updateInventoryBody = z.strictObject({
    stock: quantity,
    minStock: quantity,
    maxStock: quantity.refine((value) => value > 0),
}).refine(({ minStock, maxStock }) => minStock <= maxStock);

export const batchProductsBody = z.strictObject({ ids: z.array(uuid).min(1) });

const stockItem = z.strictObject({
    supplierProductId: uuid,
    quantity: positiveQuantity,
});
export const stockItemsBody = z.strictObject({ items: z.array(stockItem).min(1) });

export type ClientProductListQuery = z.output<typeof clientProductListQuery>;
export type SupplierProductListQuery = z.output<typeof supplierProductListQuery>;
export type CreateCategoryInput = z.output<typeof createCategoryBody>;
export type UpdateCategoryInput = z.output<typeof updateCategoryBody>;
export type CreateUnitInput = z.output<typeof createUnitBody>;
export type UpdateUnitInput = z.output<typeof updateUnitBody>;
export type CreateOriginInput = z.output<typeof createOriginBody>;
export type UpdateOriginInput = z.output<typeof updateOriginBody>;
export type CreateSupplierInput = z.output<typeof createSupplierBody>;
export type UpdateSupplierInput = z.output<typeof updateSupplierBody>;
export type CreateProductInput = z.output<typeof createProductBody>;
export type UpdateProductInput = z.output<typeof updateProductBody>;
export type CreateSupplierProductInput = z.output<typeof createSupplierProductBody>;
export type UpdateSupplierProductInput = z.output<typeof updateSupplierProductBody>;
export type CreateProductImageInput = z.output<typeof createProductImageBody>;
export type UpdateInventoryInput = z.output<typeof updateInventoryBody>;
export type StockItemInput = z.output<typeof stockItem>;
