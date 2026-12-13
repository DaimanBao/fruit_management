import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { readFileSync } from "node:fs";
import { PrismaClient as AuthPrismaClient } from "../services/auth-service/src/generated/prisma/client";
import { PrismaClient as UserPrismaClient } from "../services/user-service/src/generated/prisma/client";
import { PrismaClient as ProductPrismaClient } from "../services/product-service/src/generated/prisma/client";
import { PrismaClient as OrderPrismaClient } from "../services/order-service/src/generated/prisma/client";
import { PrismaClient as PaymentPrismaClient } from "../services/payment-service/src/generated/prisma/client";
import { PrismaClient as PromotionPrismaClient } from "../services/promotion-service/src/generated/prisma/client";

const repositoryRoot = resolve(dirname(process.argv[1]), "..", "..");
const backendRoot = resolve(repositoryRoot, "backend");
const authServiceRequire = createRequire(resolve(backendRoot, "services", "auth-service", "package.json"));
const { parse: parseDotenv } = authServiceRequire("dotenv");
const { PrismaPg } = authServiceRequire("@prisma/adapter-pg");
const { argon2id, hash: hashPassword } = authServiceRequire("argon2");

const demoPassword = "Fruit@123456";
const postgresServices = [
    "auth-service",
    "user-service",
    "product-service",
    "order-service",
    "payment-service",
    "promotion-service",
] as const;

const demoAccounts = [
    {
        accountId: "20000000-0000-4000-8000-000000000001",
        userId: "10000000-0000-4000-8000-000000000001",
        username: "admin",
        role: "ADMIN",
        displayName: "Fruit Admin",
        phone: "+84900000001",
        address: "12 Nguyen Hue, Quy Nhon, Binh Dinh",
    },
    {
        accountId: "20000000-0000-4000-8000-000000000002",
        userId: "10000000-0000-4000-8000-000000000002",
        username: "staff01",
        role: "STAFF",
        displayName: "Fruit Staff",
        phone: "+84900000002",
        address: "24 Le Loi, Quy Nhon, Binh Dinh",
    },
    {
        accountId: "20000000-0000-4000-8000-000000000003",
        userId: "10000000-0000-4000-8000-000000000003",
        username: "customer01",
        role: "CUSTOMER",
        displayName: "Fruit Customer",
        phone: "+84900000003",
        address: "Quy Nhon, Binh Dinh",
    },
] as const;

const categorySeeds = [
    { id: "30000000-0000-4000-8000-000000000001", name: "Trái cây nội địa" },
    { id: "30000000-0000-4000-8000-000000000002", name: "Trái cây nhập khẩu" },
    { id: "30000000-0000-4000-8000-000000000003", name: "Giỏ quà trái cây" },
] as const;

const unitSeeds = [
    { id: "31000000-0000-4000-8000-000000000001", name: "kg", allowDecimal: true },
    { id: "31000000-0000-4000-8000-000000000002", name: "hộp", allowDecimal: false },
] as const;

const originSeeds = [
    { id: "32000000-0000-4000-8000-000000000001", name: "Việt Nam" },
    { id: "32000000-0000-4000-8000-000000000002", name: "New Zealand" },
] as const;

const supplierSeeds = [
    {
        id: "33000000-0000-4000-8000-000000000001",
        code: "SUP-DALAT",
        name: "Nông sản Đà Lạt",
        contactName: "Nguyen Van An",
        phone: "+84911111111",
        email: "dalat@example.test",
        address: "Da Lat, Lam Dong",
    },
    {
        id: "33000000-0000-4000-8000-000000000002",
        code: "SUP-IMPORT",
        name: "Nhập khẩu trái cây",
        contactName: "Tran Thi Binh",
        phone: "+84922222222",
        email: "import@example.test",
        address: "Quy Nhon, Binh Dinh",
    },
] as const;

const productSeeds = [
    {
        id: "34000000-0000-4000-8000-000000000001",
        imageId: "35000000-0000-4000-8000-000000000001",
        name: "Táo Envy New Zealand",
        category: "Trái cây nhập khẩu",
        unit: "kg",
        origin: "New Zealand",
        supplier: "SUP-IMPORT",
        sku: "DEV-APPLE-ENVY",
        description: "Crisp imported Envy apples.",
        costPrice: "90000",
        price: "145000",
        imageUrl: "https://placehold.co/800x600/png?text=Envy+Apple",
    },
    {
        id: "34000000-0000-4000-8000-000000000002",
        imageId: "35000000-0000-4000-8000-000000000002",
        name: "Kiwi vàng New Zealand",
        category: "Trái cây nhập khẩu",
        unit: "kg",
        origin: "New Zealand",
        supplier: "SUP-IMPORT",
        sku: "DEV-KIWI-GOLD",
        description: "Golden kiwifruit; stocked for checkout smoke tests.",
        costPrice: "125000",
        price: "180000",
        imageUrl: "https://placehold.co/800x600/png?text=Golden+Kiwi",
    },
    {
        id: "34000000-0000-4000-8000-000000000003",
        imageId: "35000000-0000-4000-8000-000000000003",
        name: "Xoài cát Hòa Lộc",
        category: "Trái cây nội địa",
        unit: "kg",
        origin: "Việt Nam",
        supplier: "SUP-DALAT",
        sku: "DEV-MANGO-HOALOC",
        description: "Fresh Vietnamese Hoa Loc mangoes.",
        costPrice: "45000",
        price: "75000",
        imageUrl: "https://placehold.co/800x600/png?text=Vietnamese+Mango",
    },
    {
        id: "34000000-0000-4000-8000-000000000004",
        imageId: "35000000-0000-4000-8000-000000000004",
        name: "Dâu tây Đà Lạt",
        category: "Trái cây nội địa",
        unit: "kg",
        origin: "Việt Nam",
        supplier: "SUP-DALAT",
        sku: "DEV-STRAWBERRY-DALAT",
        description: "Fresh strawberries from Da Lat.",
        costPrice: "80000",
        price: "130000",
        imageUrl: "https://placehold.co/800x600/png?text=Da+Lat+Strawberry",
    },
    {
        id: "34000000-0000-4000-8000-000000000005",
        imageId: "35000000-0000-4000-8000-000000000005",
        name: "Giỏ quà trái cây cao cấp",
        category: "Giỏ quà trái cây",
        unit: "hộp",
        origin: "Việt Nam",
        supplier: "SUP-DALAT",
        sku: "DEV-FRUIT-GIFT-BOX",
        description: "A curated seasonal fruit gift box.",
        costPrice: "300000",
        price: "450000",
        imageUrl: "https://placehold.co/800x600/png?text=Fruit+Gift+Box",
    },
] as const;

function readServiceEnvironment(serviceName: (typeof postgresServices)[number]): Record<string, string> {
    const envPath = resolve(backendRoot, "services", serviceName, ".env");
    const environment = parseDotenv(readFileSync(envPath));
    if (!environment.DATABASE_URL) {
        throw new Error(`DATABASE_URL is missing in ${serviceName}/.env`);
    }
    return environment;
}

function safeErrorCode(error: unknown): string {
    if (!(error instanceof Error)) return "UnknownError";
    const code = "code" in error && typeof error.code === "string" ? `:${error.code}` : "";
    return `${error.name}${code}`;
}

function safeErrorSummary(error: unknown): string {
    if (!(error instanceof Error)) return "Unknown non-Error failure";
    const code = "code" in error && typeof error.code === "string" ? ` (${error.code})` : "";
    const message = error.message
        .replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, "[database URL redacted]")
        .replaceAll(demoPassword, "[demo password]");
    return `${error.name}${code}: ${message || "No diagnostic message"}`;
}

async function seedAccounts(
    authPrisma: InstanceType<typeof AuthPrismaClient>,
    userPrisma: InstanceType<typeof UserPrismaClient>,
) {
    await authPrisma.$transaction(async (transaction) => {
        for (const account of demoAccounts) {
            const passwordHash = await hashPassword(demoPassword, {
                type: argon2id,
                memoryCost: 19_456,
                timeCost: 2,
                parallelism: 1,
            });
            await transaction.account.upsert({
                where: { username: account.username },
                create: {
                    id: account.accountId,
                    userId: account.userId,
                    username: account.username,
                    passwordHash,
                    role: account.role,
                    isActive: true,
                    deletedAt: null,
                },
                update: {
                    userId: account.userId,
                    passwordHash,
                    role: account.role,
                    isActive: true,
                    deletedAt: null,
                },
            });
        }
    });

    await userPrisma.$transaction(async (transaction) => {
        for (const account of demoAccounts) {
            await transaction.user.upsert({
                where: { id: account.userId },
                create: {
                    id: account.userId,
                    displayName: account.displayName,
                    phone: account.phone,
                    address: account.address,
                },
                update: {
                    displayName: account.displayName,
                    phone: account.phone,
                    address: account.address,
                },
            });
        }
    });
}

async function seedProducts(productPrisma: InstanceType<typeof ProductPrismaClient>) {
    await productPrisma.$transaction(async (transaction) => {
        const categories = new Map<string, string>();
        for (const category of categorySeeds) {
            const record = await transaction.category.upsert({
                where: { name: category.name },
                create: { ...category, isActive: true, deletedAt: null },
                update: { isActive: true, deletedAt: null },
            });
            categories.set(category.name, record.id);
        }

        const units = new Map<string, string>();
        for (const unit of unitSeeds) {
            const record = await transaction.unit.upsert({
                where: { name: unit.name },
                create: { ...unit, isActive: true, deletedAt: null },
                update: { allowDecimal: unit.allowDecimal, isActive: true, deletedAt: null },
            });
            units.set(unit.name, record.id);
        }

        const origins = new Map<string, string>();
        for (const origin of originSeeds) {
            const record = await transaction.origin.upsert({
                where: { name: origin.name },
                create: { ...origin, isActive: true, deletedAt: null },
                update: { isActive: true, deletedAt: null },
            });
            origins.set(origin.name, record.id);
        }

        const suppliers = new Map<string, string>();
        for (const supplier of supplierSeeds) {
            const record = await transaction.supplier.upsert({
                where: { code: supplier.code },
                create: { ...supplier, isActive: true, deletedAt: null },
                update: {
                    name: supplier.name,
                    contactName: supplier.contactName,
                    phone: supplier.phone,
                    email: supplier.email,
                    address: supplier.address,
                    isActive: true,
                    deletedAt: null,
                },
            });
            suppliers.set(supplier.code, record.id);
        }

        for (const product of productSeeds) {
            const categoryId = categories.get(product.category);
            const unitId = units.get(product.unit);
            const originId = origins.get(product.origin);
            const supplierId = suppliers.get(product.supplier);
            if (!categoryId || !unitId || !originId || !supplierId) {
                throw new Error(`Missing master data for ${product.sku}`);
            }

            const productRecord = await transaction.product.upsert({
                where: {
                    name_categoryId_unitId: {
                        name: product.name,
                        categoryId,
                        unitId,
                    },
                },
                create: {
                    id: product.id,
                    name: product.name,
                    categoryId,
                    unitId,
                    isActive: true,
                    deletedAt: null,
                },
                update: { isActive: true, deletedAt: null },
            });
            const supplierProduct = await transaction.supplierProduct.upsert({
                where: { sku: product.sku },
                create: {
                    id: `36000000-0000-4000-8000-${product.id.slice(-12)}`,
                    productId: productRecord.id,
                    supplierId,
                    originId,
                    sku: product.sku,
                    description: product.description,
                    costPrice: product.costPrice,
                    price: product.price,
                    isActive: true,
                    deletedAt: null,
                },
                update: {
                    productId: productRecord.id,
                    supplierId,
                    originId,
                    description: product.description,
                    costPrice: product.costPrice,
                    price: product.price,
                    isActive: true,
                    deletedAt: null,
                },
            });

            await transaction.productImage.upsert({
                where: { id: product.imageId },
                create: {
                    id: product.imageId,
                    supplierProductId: supplierProduct.id,
                    imageUrl: product.imageUrl,
                    isMain: true,
                },
                update: {
                    supplierProductId: supplierProduct.id,
                    imageUrl: product.imageUrl,
                    isMain: true,
                },
            });
            await transaction.inventory.upsert({
                where: { supplierProductId: supplierProduct.id },
                create: {
                    supplierProductId: supplierProduct.id,
                    stock: "50",
                    minStock: "0",
                    maxStock: "1000",
                },
                update: {
                    stock: "50",
                    minStock: "0",
                    maxStock: "1000",
                },
            });
        }
    });
}

async function seedPromotions(promotionPrisma: InstanceType<typeof PromotionPrismaClient>) {
    const now = new Date();
    const startAt = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const endAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    await promotionPrisma.$transaction(async (transaction) => {
        await transaction.productDiscount.upsert({
            where: { code: "DEV-ALL-10" },
            create: {
                code: "DEV-ALL-10",
                name: "Ưu đãi trái cây 10%",
                description: "Development promotion for all active fruit products.",
                discountPercent: "10",
                applyToAll: true,
                startAt,
                endAt,
                isActive: true,
                deletedAt: null,
            },
            update: {
                name: "Ưu đãi trái cây 10%",
                description: "Development promotion for all active fruit products.",
                discountPercent: "10",
                applyToAll: true,
                startAt,
                endAt,
                isActive: true,
                deletedAt: null,
            },
        });

        await transaction.voucher.upsert({
            where: { code: "WELCOME20K" },
            create: {
                code: "WELCOME20K",
                name: "Voucher chào mừng 20K",
                description: "Development voucher for checkout smoke tests.",
                discountAmount: "20000",
                minOrderAmount: "100000",
                usageLimit: 100,
                perUserLimit: 5,
                startAt,
                endAt,
                isActive: true,
                deletedAt: null,
            },
            update: {
                name: "Voucher chào mừng 20K",
                description: "Development voucher for checkout smoke tests.",
                discountAmount: "20000",
                minOrderAmount: "100000",
                usageLimit: 100,
                perUserLimit: 5,
                startAt,
                endAt,
                isActive: true,
                deletedAt: null,
            },
        });
    });
}

async function main() {
    console.log("Checking all six development database connections.");
    const [authEnvironment, userEnvironment, productEnvironment, orderEnvironment, paymentEnvironment, promotionEnvironment] =
        postgresServices.map(readServiceEnvironment);
    console.log("Loaded DATABASE_URL values from all six service env files.");
    const clients = {
        auth: new AuthPrismaClient({
            adapter: new PrismaPg({ connectionString: authEnvironment.DATABASE_URL }),
        }),
        user: new UserPrismaClient({
            adapter: new PrismaPg({ connectionString: userEnvironment.DATABASE_URL }),
        }),
        product: new ProductPrismaClient({
            adapter: new PrismaPg({ connectionString: productEnvironment.DATABASE_URL }),
        }),
        order: new OrderPrismaClient({
            adapter: new PrismaPg({ connectionString: orderEnvironment.DATABASE_URL }),
        }),
        payment: new PaymentPrismaClient({
            adapter: new PrismaPg({ connectionString: paymentEnvironment.DATABASE_URL }),
        }),
        promotion: new PromotionPrismaClient({
            adapter: new PrismaPg({ connectionString: promotionEnvironment.DATABASE_URL }),
        }),
    };

    try {
        for (const [serviceName, client] of Object.entries(clients)) {
            console.log(`Connecting to ${serviceName} database.`);
            try {
                await client.$connect();
                await client.$queryRaw`SELECT 1`;
            } catch (error) {
                throw new Error(
                    `Could not connect to ${serviceName} database (${safeErrorCode(error)}). Check PostgreSQL and the service DATABASE_URL.`,
                );
            }
        }

        await seedAccounts(clients.auth, clients.user);
        await seedProducts(clients.product);
        await seedPromotions(clients.promotion);
        console.log("Seeded 3 demo accounts, 5 products, 1 active product discount, and voucher WELCOME20K.");
    } finally {
        await Promise.all(Object.values(clients).map((client) => client.$disconnect()));
    }
}

main().catch((error: unknown) => {
    console.log("Seed failed.");
    console.error(safeErrorSummary(error));
    process.exitCode = 1;
});
