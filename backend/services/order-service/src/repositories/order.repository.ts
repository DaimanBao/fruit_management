import { Prisma } from "../generated/prisma/client";
import prisma from "../config/prisma";
import type { OrderStatus } from "../generated/prisma/client";

type Transaction = Prisma.TransactionClient;

const orderWithItems = { items: { orderBy: [{ id: "asc" }] } } satisfies Prisma.OrderInclude;

export const orderRepository = {
    transaction: <Result>(callback: (transaction: Transaction) => Promise<Result>) => prisma.$transaction(callback),

    getOrCreateCart: (userId: string) => prisma.cart.upsert({
        where: { userId },
        update: {},
        create: { userId },
        include: { items: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
    }),

    upsertCartItem: (transaction: Transaction, cartId: string, supplierProductId: string, quantity: number) =>
        transaction.cartItem.upsert({
            where: { cartId_supplierProductId: { cartId, supplierProductId } },
            update: { quantity: { increment: new Prisma.Decimal(quantity) } },
            create: { cartId, supplierProductId, quantity: new Prisma.Decimal(quantity) },
        }),

    updateCartItemQuantity: (transaction: Transaction, id: string, quantity: number) =>
        transaction.cartItem.update({
            where: { id },
            data: { quantity: new Prisma.Decimal(quantity) },
        }),

    findCartItem: (id: string, cartId: string) =>
        prisma.cartItem.findFirst({ where: { id, cartId } }),

    findCartItemsByIds: (cartId: string, ids: string[]) =>
        prisma.cartItem.findMany({ where: { cartId, id: { in: ids } } }),

    deleteCartItem: (id: string, cartId: string) =>
        prisma.cartItem.deleteMany({ where: { id, cartId } }),

    deleteCartItems: (cartId: string, ids?: string[]) =>
        prisma.cartItem.deleteMany({
            where: { cartId, ...(ids ? { id: { in: ids } } : {}) },
        }),

    createOrder: (data: Prisma.OrderCreateInput) =>
        prisma.order.create({ data, include: orderWithItems }),

    findOrderById: (id: string) =>
        prisma.order.findUnique({ where: { id }, include: orderWithItems }),

    listOrders: async (where: Prisma.OrderWhereInput, page: number, limit: number) => {
        const [orders, totalItems] = await Promise.all([
            prisma.order.findMany({
                where,
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                skip: (page - 1) * limit,
                take: limit,
            }),
            prisma.order.count({ where }),
        ]);
        return { orders, totalItems };
    },

    updateOrderIfStatus: (id: string, statuses: OrderStatus[], data: Prisma.OrderUpdateManyMutationInput) =>
        prisma.order.updateMany({ where: { id, status: { in: statuses } }, data }),
};
