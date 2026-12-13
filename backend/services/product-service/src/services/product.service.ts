import { AppError } from "@fruit-management/shared";
import { randomUUID } from "node:crypto";
import { Prisma } from "../generated/prisma/client";
import { productRepository, type SupplierProductDetails } from "../repositories/product.repository";
import type {
    ClientProductListQuery,
    CreateCategoryInput,
    CreateOriginInput,
    CreateProductImageInput,
    CreateProductInput,
    CreateSupplierInput,
    CreateSupplierProductInput,
    CreateUnitInput,
    StockItemInput,
    SupplierProductListQuery,
    UpdateCategoryInput,
    UpdateInventoryInput,
    UpdateOriginInput,
    UpdateProductInput,
    UpdateSupplierInput,
    UpdateSupplierProductInput,
    UpdateUnitInput,
} from "../validators/product.validator";

const DEFAULT_MAX_STOCK = 1000;

function isPrismaError(error: unknown, code: string): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

async function withUniqueConflict<T>(operation: () => Promise<T>, resource: string): Promise<T> {
    try {
        return await operation();
    } catch (error) {
        if (isPrismaError(error, "P2002")) {
            throw new AppError(409, "DUPLICATE_RESOURCE", `${resource} already exists`);
        }
        throw error;
    }
}

async function withExistingRecord<T>(
    operation: () => Promise<T>,
    resource: string,
    errorCode: string,
): Promise<T> {
    try {
        return await withUniqueConflict(operation, resource);
    } catch (error) {
        if (isPrismaError(error, "P2025")) throw missingResource(resource, errorCode);
        throw error;
    }
}

function missingResource(resource: string, errorCode: string): AppError {
    return new AppError(404, errorCode, `${resource} not found`);
}

function categoryNotFound(): AppError {
    return missingResource("Category", "CATEGORY_NOT_FOUND");
}

function unitNotFound(): AppError {
    return missingResource("Unit", "UNIT_NOT_FOUND");
}

function originNotFound(): AppError {
    return missingResource("Origin", "ORIGIN_NOT_FOUND");
}

function supplierNotFound(): AppError {
    return missingResource("Supplier", "SUPPLIER_NOT_FOUND");
}

function productNotFound(): AppError {
    return missingResource("Product", "PRODUCT_NOT_FOUND");
}

function supplierProductNotFound(): AppError {
    return missingResource("Supplier product", "PRODUCT_NOT_FOUND");
}

function inventoryNotFound(): AppError {
    return missingResource("Inventory", "INVENTORY_NOT_FOUND");
}

function isEligibleForSale(supplierProduct: SupplierProductDetails): boolean {
    const mainImageCount = supplierProduct.images.filter((image) => image.isMain).length;
    return supplierProduct.isActive
        && supplierProduct.deletedAt === null
        && supplierProduct.product.isActive
        && supplierProduct.product.deletedAt === null
        && supplierProduct.product.category.isActive
        && supplierProduct.product.category.deletedAt === null
        && supplierProduct.product.unit.isActive
        && supplierProduct.product.unit.deletedAt === null
        && supplierProduct.supplier.isActive
        && supplierProduct.supplier.deletedAt === null
        && supplierProduct.origin.isActive
        && supplierProduct.origin.deletedAt === null
        && supplierProduct.inventory !== null
        && mainImageCount === 1;
}

function assertUnitAllowsQuantities(allowDecimal: boolean, values: number[]): void {
    if (!allowDecimal && values.some((value) => !Number.isInteger(value))) {
        throw new AppError(400, "INVALID_QUANTITY", "Fractional quantities are not allowed for this unit");
    }
}

function assertSupplierProductUnitAllowsQuantities(
    supplierProduct: SupplierProductDetails,
    values: number[],
): void {
    assertUnitAllowsQuantities(supplierProduct.product.unit.allowDecimal, values);
}

function toClientProduct(supplierProduct: SupplierProductDetails) {
    return {
        id: supplierProduct.id,
        productId: supplierProduct.productId,
        supplierId: supplierProduct.supplierId,
        originId: supplierProduct.originId,
        sku: supplierProduct.sku,
        description: supplierProduct.description,
        price: supplierProduct.price,
        isActive: supplierProduct.isActive,
        product: {
            id: supplierProduct.product.id,
            name: supplierProduct.product.name,
            category: {
                id: supplierProduct.product.category.id,
                name: supplierProduct.product.category.name,
            },
            unit: {
                id: supplierProduct.product.unit.id,
                name: supplierProduct.product.unit.name,
                allowDecimal: supplierProduct.product.unit.allowDecimal,
            },
        },
        supplier: {
            id: supplierProduct.supplier.id,
            name: supplierProduct.supplier.name,
        },
        origin: {
            id: supplierProduct.origin.id,
            name: supplierProduct.origin.name,
        },
        images: supplierProduct.images.map(({ id, imageUrl, isMain }) => ({ id, imageUrl, isMain })),
        inventory: supplierProduct.inventory ? { stock: supplierProduct.inventory.stock } : null,
    };
}

async function ensureActiveCategory(id: string): Promise<void> {
    if (!await productRepository.findActiveCategoryById(id)) throw categoryNotFound();
}

async function ensureActiveUnit(id: string): Promise<void> {
    if (!await productRepository.findActiveUnitById(id)) throw unitNotFound();
}

async function ensureActiveSupplierProductDependencies(
    input: Pick<CreateSupplierProductInput, "productId" | "supplierId" | "originId">,
) {
    const [product, supplier, origin] = await Promise.all([
        productRepository.findActiveProductById(input.productId),
        productRepository.findActiveSupplierById(input.supplierId),
        productRepository.findActiveOriginById(input.originId),
    ]);
    if (!product) throw productNotFound();
    if (!supplier) throw supplierNotFound();
    if (!origin) throw originNotFound();
    return product;
}

async function ensureExistingSupplierProduct(id: string): Promise<SupplierProductDetails> {
    const supplierProduct = await productRepository.findSupplierProductById(id);
    if (!supplierProduct) throw supplierProductNotFound();
    return supplierProduct;
}

async function createMasterRecord<T>(operation: () => Promise<T>, resource: string): Promise<T> {
    return withUniqueConflict(operation, resource);
}

async function updateMasterRecord<T>(
    findById: (id: string) => Promise<unknown>,
    update: () => Promise<T>,
    id: string,
    resource: string,
    errorCode: string,
): Promise<T> {
    if (!await findById(id)) throw missingResource(resource, errorCode);
    return withExistingRecord(update, resource, errorCode);
}

async function softDeleteMasterRecord(
    operation: () => Promise<{ count: number }>,
    resource: string,
    errorCode: string,
): Promise<void> {
    const result = await operation();
    if (!result.count) throw missingResource(resource, errorCode);
}

export const productService = {
    listClientCategories: () => productRepository.listCategories().then((categories) =>
        categories.filter((category) => category.isActive && category.deletedAt === null)),

    async listClientProducts(query: ClientProductListQuery) {
        const candidates = await productRepository.listClientSupplierProducts(query);
        const available = candidates.filter(isEligibleForSale);
        const totalItems = available.length;
        const items = available
            .slice((query.page - 1) * query.limit, query.page * query.limit)
            .map(toClientProduct);
        return {
            items,
            pagination: {
                page: query.page,
                limit: query.limit,
                totalItems,
                totalPages: Math.ceil(totalItems / query.limit),
            },
        };
    },

    async getClientProduct(id: string) {
        const supplierProduct = await productRepository.findClientSupplierProductById(id);
        if (!supplierProduct || !isEligibleForSale(supplierProduct)) throw supplierProductNotFound();
        return toClientProduct(supplierProduct);
    },

    listCategories: () => productRepository.listCategories(),
    createCategory: (input: CreateCategoryInput) =>
        createMasterRecord(() => productRepository.createCategory(input.name), "Category"),
    updateCategory: (id: string, input: UpdateCategoryInput) =>
        updateMasterRecord(
            productRepository.findCategoryById,
            () => productRepository.updateCategory(id, input),
            id,
            "Category",
            "CATEGORY_NOT_FOUND",
        ),
    deleteCategory: (id: string) =>
        softDeleteMasterRecord(() => productRepository.softDeleteCategory(id), "Category", "CATEGORY_NOT_FOUND"),

    listUnits: () => productRepository.listUnits(),
    createUnit: (input: CreateUnitInput) => createMasterRecord(
        () => productRepository.createUnit(input),
        "Unit",
    ),
    updateUnit: (id: string, input: UpdateUnitInput) =>
        updateMasterRecord(
            productRepository.findUnitById,
            () => productRepository.updateUnit(id, input),
            id,
            "Unit",
            "UNIT_NOT_FOUND",
        ),
    deleteUnit: (id: string) =>
        softDeleteMasterRecord(() => productRepository.softDeleteUnit(id), "Unit", "UNIT_NOT_FOUND"),

    listOrigins: () => productRepository.listOrigins(),
    createOrigin: (input: CreateOriginInput) =>
        createMasterRecord(() => productRepository.createOrigin(input.name), "Origin"),
    updateOrigin: (id: string, input: UpdateOriginInput) =>
        updateMasterRecord(
            productRepository.findOriginById,
            () => productRepository.updateOrigin(id, input),
            id,
            "Origin",
            "ORIGIN_NOT_FOUND",
        ),
    deleteOrigin: (id: string) =>
        softDeleteMasterRecord(() => productRepository.softDeleteOrigin(id), "Origin", "ORIGIN_NOT_FOUND"),

    listSuppliers: () => productRepository.listSuppliers(),
    createSupplier: (input: CreateSupplierInput) => createMasterRecord(
        () => productRepository.createSupplier({
            ...input,
            contactName: input.contactName ?? null,
            email: input.email ?? null,
        }),
        "Supplier",
    ),
    updateSupplier: (id: string, input: UpdateSupplierInput) =>
        updateMasterRecord(
            productRepository.findSupplierById,
            () => productRepository.updateSupplier(id, input),
            id,
            "Supplier",
            "SUPPLIER_NOT_FOUND",
        ),
    deleteSupplier: (id: string) =>
        softDeleteMasterRecord(() => productRepository.softDeleteSupplier(id), "Supplier", "SUPPLIER_NOT_FOUND"),

    listProducts: () => productRepository.listProducts(),
    async createProduct(input: CreateProductInput) {
        await Promise.all([ensureActiveCategory(input.categoryId), ensureActiveUnit(input.unitId)]);
        return createMasterRecord(() => productRepository.createProduct({
            name: input.name,
            isActive: input.isActive,
            category: { connect: { id: input.categoryId } },
            unit: { connect: { id: input.unitId } },
        }), "Product");
    },
    async updateProduct(id: string, input: UpdateProductInput) {
        if (!await productRepository.findProductById(id)) throw productNotFound();
        if (input.categoryId) await ensureActiveCategory(input.categoryId);
        if (input.unitId) await ensureActiveUnit(input.unitId);
        const data: Prisma.ProductUpdateInput = {};
        if (input.name !== undefined) data.name = input.name;
        if (input.isActive !== undefined) data.isActive = input.isActive;
        if (input.categoryId) data.category = { connect: { id: input.categoryId } };
        if (input.unitId) data.unit = { connect: { id: input.unitId } };
        return withExistingRecord(
            () => productRepository.updateProduct(id, data),
            "Product",
            "PRODUCT_NOT_FOUND",
        );
    },
    async deleteProduct(id: string) {
        const result = await productRepository.softDeleteProduct(id);
        if (!result.count) throw productNotFound();
    },

    listSupplierProducts: (query: SupplierProductListQuery) =>
        productRepository.findManagementSupplierProducts(query).then(({ items, totalItems }) => ({
            items,
            pagination: {
                page: query.page,
                limit: query.limit,
                totalItems,
                totalPages: Math.ceil(totalItems / query.limit),
            },
        })),
    getSupplierProduct: async (id: string) => {
        const supplierProduct = await productRepository.findSupplierProductById(id);
        if (!supplierProduct) throw supplierProductNotFound();
        return supplierProduct;
    },
    async createSupplierProduct(input: CreateSupplierProductInput) {
        const product = await ensureActiveSupplierProductDependencies(input);
        const stock = input.initialStock ?? 0;
        const minStock = input.minStock ?? 0;
        const maxStock = input.maxStock ?? DEFAULT_MAX_STOCK;
        assertUnitAllowsQuantities(product.unit.allowDecimal, [stock, minStock, maxStock]);

        return withUniqueConflict(() => productRepository.transaction(async (transaction) => {
            const supplierProduct = await productRepository.createSupplierProduct(transaction, {
                sku: input.sku ?? `SKU-${randomUUID()}`,
                description: input.description ?? null,
                costPrice: new Prisma.Decimal(input.costPrice),
                price: new Prisma.Decimal(input.price),
                isActive: input.isActive,
                product: { connect: { id: input.productId } },
                supplier: { connect: { id: input.supplierId } },
                origin: { connect: { id: input.originId } },
            });
            if (input.imageUrl) {
                await productRepository.createProductImage(transaction, supplierProduct.id, input.imageUrl, true);
            }
            await productRepository.createInventory(transaction, supplierProduct.id, stock, minStock, maxStock);
            const created = await productRepository.findSupplierProductById(supplierProduct.id, transaction);
            if (!created) throw supplierProductNotFound();
            return created;
        }), "Supplier product");
    },
    async updateSupplierProduct(id: string, input: UpdateSupplierProductInput) {
        await ensureExistingSupplierProduct(id);
        if (input.originId && !await productRepository.findActiveOriginById(input.originId)) {
            throw originNotFound();
        }
        const data: Prisma.SupplierProductUpdateInput = {};
        if (input.originId) data.origin = { connect: { id: input.originId } };
        if (input.description !== undefined) data.description = input.description;
        if (input.costPrice !== undefined) data.costPrice = new Prisma.Decimal(input.costPrice);
        if (input.price !== undefined) data.price = new Prisma.Decimal(input.price);
        if (input.isActive !== undefined) data.isActive = input.isActive;
        return withExistingRecord(
            () => productRepository.updateSupplierProduct(id, data),
            "Supplier product",
            "PRODUCT_NOT_FOUND",
        );
    },
    async deleteSupplierProduct(id: string) {
        const result = await productRepository.softDeleteSupplierProduct(id);
        if (!result.count) throw supplierProductNotFound();
    },

    async addProductImage(id: string, input: CreateProductImageInput) {
        return productRepository.transaction(async (transaction) => {
            await productRepository.lockSupplierProduct(transaction, id);
            if (!await productRepository.findSupplierProductById(id, transaction)) throw supplierProductNotFound();
            const images = await productRepository.listProductImages(transaction, id);
            const hasMainImage = images.some((image) => image.isMain);
            const isMain = input.isMain || images.length === 0 || !hasMainImage;
            if (isMain) await productRepository.clearMainProductImages(transaction, id);
            return productRepository.createProductImage(transaction, id, input.imageUrl, isMain);
        });
    },
    async deleteProductImage(id: string, imageId: string) {
        return productRepository.transaction(async (transaction) => {
            await productRepository.lockSupplierProduct(transaction, id);
            if (!await productRepository.findSupplierProductById(id, transaction)) throw supplierProductNotFound();
            const image = await productRepository.findProductImage(transaction, id, imageId);
            if (!image) throw missingResource("Product image", "PRODUCT_IMAGE_NOT_FOUND");
            await productRepository.deleteProductImage(transaction, image.id);
            if (image.isMain) {
                const [nextImage] = await productRepository.listProductImages(transaction, id);
                if (nextImage) {
                    await productRepository.clearMainProductImages(transaction, id);
                    await productRepository.setMainProductImage(transaction, nextImage.id);
                }
            }
        });
    },
    async updateInventory(id: string, input: UpdateInventoryInput) {
        const supplierProduct = await ensureExistingSupplierProduct(id);
        assertSupplierProductUnitAllowsQuantities(supplierProduct, [input.stock, input.minStock, input.maxStock]);
        return productRepository.upsertInventory(id, input);
    },

    async getBatchProducts(ids: string[]) {
        const products = await productRepository.listProductsByIds(ids);
        return products.map((supplierProduct) => ({
            id: supplierProduct.id,
            productId: supplierProduct.productId,
            supplierId: supplierProduct.supplierId,
            originId: supplierProduct.originId,
            sku: supplierProduct.sku,
            description: supplierProduct.description,
            costPrice: supplierProduct.costPrice,
            price: supplierProduct.price,
            isActive: supplierProduct.isActive,
            product: {
                id: supplierProduct.product.id,
                name: supplierProduct.product.name,
                unit: {
                    id: supplierProduct.product.unit.id,
                    name: supplierProduct.product.unit.name,
                    allowDecimal: supplierProduct.product.unit.allowDecimal,
                },
            },
            supplier: {
                id: supplierProduct.supplier.id,
                name: supplierProduct.supplier.name,
            },
            images: supplierProduct.images
                .filter((image) => image.isMain)
                .map(({ id, imageUrl, isMain }) => ({ id, imageUrl, isMain })),
            inventory: supplierProduct.inventory ? { stock: supplierProduct.inventory.stock } : null,
            isAvailable: isEligibleForSale(supplierProduct),
        }));
    },

    async deductStock(items: StockItemInput[]): Promise<void> {
        await productRepository.transaction(async (transaction) => {
            const orderedItems = [...items].sort((left, right) =>
                left.supplierProductId.localeCompare(right.supplierProductId));
            for (const item of orderedItems) {
                const supplierProduct = await productRepository.findSellableSupplierProductForStock(
                    item.supplierProductId,
                    transaction,
                );
                if (!supplierProduct || !isEligibleForSale(supplierProduct)) throw supplierProductNotFound();
                assertSupplierProductUnitAllowsQuantities(supplierProduct, [item.quantity]);
                const result = await productRepository.decrementInventoryIfEnough(
                    transaction,
                    item.supplierProductId,
                    item.quantity,
                );
                if (!result.count) {
                    throw new AppError(409, "INSUFFICIENT_STOCK", "Requested quantity exceeds available stock");
                }
            }
        });
    },

    async restoreStock(items: StockItemInput[]): Promise<void> {
        await productRepository.transaction(async (transaction) => {
            const orderedItems = [...items].sort((left, right) =>
                left.supplierProductId.localeCompare(right.supplierProductId));
            for (const item of orderedItems) {
                const supplierProduct = await productRepository.findSupplierProductForStock(
                    item.supplierProductId,
                    transaction,
                );
                if (!supplierProduct || !supplierProduct.inventory) throw inventoryNotFound();
                assertSupplierProductUnitAllowsQuantities(supplierProduct, [item.quantity]);
                const result = await productRepository.incrementInventory(
                    transaction,
                    item.supplierProductId,
                    item.quantity,
                );
                if (!result.count) throw inventoryNotFound();
            }
        });
    },
};
