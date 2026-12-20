import prisma from "../config/prisma";
import { Prisma } from "../generated/prisma/client";
import type {
    ClientProductListQuery,
    SupplierProductListQuery,
} from "../validators/product.validator";

const supplierProductDetails = {
    product: { include: { category: true, unit: true } },
    supplier: true,
    origin: true,
    images: { orderBy: [{ isMain: "desc" }, { createdAt: "asc" }, { id: "asc" }] },
    inventory: true,
} satisfies Prisma.SupplierProductInclude;

export type SupplierProductDetails = Prisma.SupplierProductGetPayload<{
    include: typeof supplierProductDetails;
}>;
type Transaction = Prisma.TransactionClient;

const activeRecord = { isActive: true, deletedAt: null };
const sellableSupplierProductWhere: Prisma.SupplierProductWhereInput = {
    isActive: true,
    deletedAt: null,
    product: {
        ...activeRecord,
        category: activeRecord,
        unit: activeRecord,
    },
    supplier: activeRecord,
    origin: activeRecord,
    inventory: { isNot: null },
    images: { some: { isMain: true } },
};

function literalContains(search: string) {
    return search.replace(/[\\%_]/g, "\\$&");
}

function clientProductWhere(query: ClientProductListQuery): Prisma.SupplierProductWhereInput {
    const where: Prisma.SupplierProductWhereInput = { ...sellableSupplierProductWhere };
    if (query.categoryId) where.AND = [{ product: { is: { categoryId: query.categoryId } } }];
    if (query.supplierId) where.supplierId = query.supplierId;
    if (query.originId) where.originId = query.originId;
    if (query.search) {
        const contains = literalContains(query.search);
        where.OR = [
            { sku: { contains, mode: "insensitive" } },
            { product: { name: { contains, mode: "insensitive" } } },
        ];
    }
    return where;
}

function managementSupplierProductWhere(query: SupplierProductListQuery): Prisma.SupplierProductWhereInput {
    const where: Prisma.SupplierProductWhereInput = { deletedAt: null };
    if (query.productId) where.productId = query.productId;
    if (query.supplierId) where.supplierId = query.supplierId;
    if (query.search) {
        const contains = literalContains(query.search);
        where.OR = [
            { sku: { contains, mode: "insensitive" } },
            { product: { name: { contains, mode: "insensitive" } } },
        ];
    }
    return where;
}

export const productRepository = {
    transaction: <Result>(callback: (transaction: Transaction) => Promise<Result>) => prisma.$transaction(callback),

    listCategories: () => prisma.category.findMany({
        where: { deletedAt: null },
        orderBy: [{ name: "asc" }, { id: "asc" }],
    }),
    findCategoryById: (id: string) => prisma.category.findFirst({ where: { id, deletedAt: null } }),
    createCategory: (name: string) => prisma.category.create({ data: { name } }),
    updateCategory: (id: string, data: Prisma.CategoryUpdateInput) =>
        prisma.category.update({ where: { id, deletedAt: null }, data }),
    softDeleteCategory: (id: string) => prisma.category.updateMany({
        where: { id, deletedAt: null },
        data: { isActive: false, deletedAt: new Date() },
    }),

    listUnits: () => prisma.unit.findMany({
        where: { deletedAt: null },
        orderBy: [{ name: "asc" }, { id: "asc" }],
    }),
    findUnitById: (id: string) => prisma.unit.findFirst({ where: { id, deletedAt: null } }),
    createUnit: (data: Prisma.UnitCreateInput) => prisma.unit.create({ data }),
    updateUnit: (id: string, data: Prisma.UnitUpdateInput) =>
        prisma.unit.update({ where: { id, deletedAt: null }, data }),
    softDeleteUnit: (id: string) => prisma.unit.updateMany({
        where: { id, deletedAt: null },
        data: { isActive: false, deletedAt: new Date() },
    }),

    listOrigins: () => prisma.origin.findMany({
        where: { deletedAt: null },
        orderBy: [{ name: "asc" }, { id: "asc" }],
    }),
    findOriginById: (id: string) => prisma.origin.findFirst({ where: { id, deletedAt: null } }),
    createOrigin: (name: string) => prisma.origin.create({ data: { name } }),
    updateOrigin: (id: string, data: Prisma.OriginUpdateInput) =>
        prisma.origin.update({ where: { id, deletedAt: null }, data }),
    softDeleteOrigin: (id: string) => prisma.origin.updateMany({
        where: { id, deletedAt: null },
        data: { isActive: false, deletedAt: new Date() },
    }),

    listSuppliers: () => prisma.supplier.findMany({
        where: { deletedAt: null },
        orderBy: [{ name: "asc" }, { id: "asc" }],
    }),
    findSupplierById: (id: string) => prisma.supplier.findFirst({ where: { id, deletedAt: null } }),
    createSupplier: (data: Prisma.SupplierCreateInput) => prisma.supplier.create({ data }),
    updateSupplier: (id: string, data: Prisma.SupplierUpdateInput) =>
        prisma.supplier.update({ where: { id, deletedAt: null }, data }),
    softDeleteSupplier: (id: string) => prisma.supplier.updateMany({
        where: { id, deletedAt: null },
        data: { isActive: false, deletedAt: new Date() },
    }),

    listProducts: () => prisma.product.findMany({
        where: { deletedAt: null },
        include: { category: true, unit: true },
        orderBy: [{ name: "asc" }, { id: "asc" }],
    }),
    findProductById: (id: string) => prisma.product.findFirst({
        where: { id, deletedAt: null },
        include: { category: true, unit: true },
    }),
    findActiveCategoryById: (id: string) => prisma.category.findFirst({
        where: { id, ...activeRecord },
    }),
    findActiveUnitById: (id: string) => prisma.unit.findFirst({
        where: { id, ...activeRecord },
    }),
    createProduct: (data: Prisma.ProductCreateInput) => prisma.product.create({
        data,
        include: { category: true, unit: true },
    }),
    updateProduct: (id: string, data: Prisma.ProductUpdateInput) => prisma.product.update({
        where: { id, deletedAt: null },
        data,
        include: { category: true, unit: true },
    }),
    softDeleteProduct: (id: string) => prisma.product.updateMany({
        where: { id, deletedAt: null },
        data: { isActive: false, deletedAt: new Date() },
    }),

    listClientSupplierProducts: (query: ClientProductListQuery) =>
        prisma.supplierProduct.findMany({
            where: clientProductWhere(query),
            include: supplierProductDetails,
            orderBy: [{ product: { name: "asc" } }, { id: "asc" }],
        }),
    findClientSupplierProductById: (id: string) => prisma.supplierProduct.findFirst({
        where: { ...sellableSupplierProductWhere, id },
        include: supplierProductDetails,
    }),
    findSupplierProductById: (id: string, transaction?: Transaction) => {
        const client = transaction ?? prisma;
        return client.supplierProduct.findFirst({
            where: { id, deletedAt: null },
            include: supplierProductDetails,
        });
    },
    updateSupplierProduct: (id: string, data: Prisma.SupplierProductUpdateInput) =>
        prisma.supplierProduct.update({ where: { id, deletedAt: null }, data, include: supplierProductDetails }),
    softDeleteSupplierProduct: (id: string) => prisma.supplierProduct.updateMany({
        where: { id, deletedAt: null },
        data: { isActive: false, deletedAt: new Date() },
    }),
    findSupplierProductForStock: (id: string, transaction: Transaction) =>
        transaction.supplierProduct.findUnique({
            where: { id },
            include: supplierProductDetails,
        }),
    findSellableSupplierProductForStock: (id: string, transaction: Transaction) =>
        transaction.supplierProduct.findFirst({
            where: { ...sellableSupplierProductWhere, id },
            include: supplierProductDetails,
        }),
    findManagementSupplierProducts: async (query: SupplierProductListQuery) => {
        const where = managementSupplierProductWhere(query);
        const [items, totalItems] = await prisma.$transaction([
            prisma.supplierProduct.findMany({
                where,
                include: supplierProductDetails,
                orderBy: [{ createdAt: "desc" }, { id: "asc" }],
                skip: (query.page - 1) * query.limit,
                take: query.limit,
            }),
            prisma.supplierProduct.count({ where }),
        ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
        return { items, totalItems };
    },
    findActiveProductById: (id: string) => prisma.product.findFirst({
        where: { id, ...activeRecord },
        include: { unit: true },
    }),
    findActiveSupplierById: (id: string) => prisma.supplier.findFirst({
        where: { id, ...activeRecord },
    }),
    findActiveOriginById: (id: string) => prisma.origin.findFirst({
        where: { id, ...activeRecord },
    }),
    createSupplierProduct: (transaction: Transaction, data: Prisma.SupplierProductCreateInput) =>
        transaction.supplierProduct.create({ data }),
    createInventory: (
        transaction: Transaction,
        supplierProductId: string,
        stock: number,
        minStock: number,
        maxStock: number,
    ) => transaction.inventory.create({
        data: {
            supplierProduct: { connect: { id: supplierProductId } },
            stock: new Prisma.Decimal(stock),
            minStock: new Prisma.Decimal(minStock),
            maxStock: new Prisma.Decimal(maxStock),
        },
    }),
    upsertInventory: (
        supplierProductId: string,
        data: { stock: number; minStock: number; maxStock: number },
    ) => prisma.inventory.upsert({
        where: { supplierProductId },
        create: {
            supplierProduct: { connect: { id: supplierProductId } },
            stock: new Prisma.Decimal(data.stock),
            minStock: new Prisma.Decimal(data.minStock),
            maxStock: new Prisma.Decimal(data.maxStock),
        },
        update: {
            stock: new Prisma.Decimal(data.stock),
            minStock: new Prisma.Decimal(data.minStock),
            maxStock: new Prisma.Decimal(data.maxStock),
        },
    }),
    decrementInventoryIfEnough: (transaction: Transaction, id: string, quantity: number) =>
        transaction.inventory.updateMany({
            where: { supplierProductId: id, stock: { gte: new Prisma.Decimal(quantity) } },
            data: { stock: { decrement: new Prisma.Decimal(quantity) } },
        }),
    incrementInventory: (transaction: Transaction, id: string, quantity: number) =>
        transaction.inventory.updateMany({
            where: { supplierProductId: id },
            data: { stock: { increment: new Prisma.Decimal(quantity) } },
        }),
    listProductsByIds: (ids: string[]) => prisma.supplierProduct.findMany({
        where: { id: { in: ids } },
        include: supplierProductDetails,
    }),

    lockSupplierProduct: (transaction: Transaction, id: string) =>
        transaction.$queryRaw<{ id: string }[]>`
            SELECT "id" FROM "SupplierProduct" WHERE "id" = ${id}::uuid FOR UPDATE`,
    listProductImages: (transaction: Transaction, supplierProductId: string) =>
        transaction.productImage.findMany({
            where: { supplierProductId },
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        }),
    createProductImage: (transaction: Transaction, supplierProductId: string, imageUrl: string, isMain: boolean) =>
        transaction.productImage.create({ data: { supplierProductId, imageUrl, isMain } }),
    clearMainProductImages: (transaction: Transaction, supplierProductId: string) =>
        transaction.productImage.updateMany({ where: { supplierProductId }, data: { isMain: false } }),
    findProductImage: (transaction: Transaction, supplierProductId: string, imageId: string) =>
        transaction.productImage.findFirst({ where: { supplierProductId, id: imageId } }),
    deleteProductImage: (transaction: Transaction, imageId: string) =>
        transaction.productImage.delete({ where: { id: imageId } }),
    setMainProductImage: (transaction: Transaction, imageId: string) =>
        transaction.productImage.update({ where: { id: imageId }, data: { isMain: true } }),
};
