import prisma from "../config/prisma";
import type { Prisma } from "../generated/prisma/client";
import type { CreateUserInput, UserListQuery } from "../validators/user.validator";

type UserUpdate = Partial<Pick<Prisma.UserCreateInput, "displayName" | "address" | "phone" | "email">>;

export const userRepository = {
    create: (input: CreateUserInput) => prisma.user.create({
        data: { ...input, phone: input.phone ?? null, email: input.email ?? null, address: null, image: null },
    }),
    findById: (id: string) => prisma.user.findUnique({ where: { id } }),
    findByIds: (ids: readonly string[]) => (ids.length
        ? prisma.user.findMany({ where: { id: { in: [...ids] } } })
        : Promise.resolve([])),
    findByEmail: (email: string) => prisma.user.findUnique({ where: { email } }),
    update: (id: string, data: UserUpdate) => prisma.user.update({ where: { id }, data }),

    async listCustomers(customerIds: readonly string[], { page, limit, search }: UserListQuery) {
        const where: Prisma.UserWhereInput = { id: { in: [...customerIds] } };
        if (search) {
            // Prisma contains uses LIKE. Escape its pattern characters for literal substring search.
            const contains = search.replace(/[\\%_]/g, "\\$&");
            const match = { contains, mode: "insensitive" as const };
            where.OR = [{ displayName: match }, { phone: match }, { email: match }];
        }
        const [users, totalItems] = await prisma.$transaction([
            prisma.user.findMany({
                where,
                orderBy: [{ createdAt: "desc" }, { id: "asc" }],
                skip: (page - 1) * limit,
                take: limit,
            }),
            prisma.user.count({ where }),
        ], { isolationLevel: "RepeatableRead" });
        return { users, totalItems };
    },

    replaceImage(id: string, image: string | null) {
        return prisma.$transaction(async (transaction) => {
            // Serialize changes to this user's image and return the exact value replaced.
            const [profile] = await transaction.$queryRaw<{ image: string | null }[]>`
                SELECT "image" FROM "User" WHERE "id" = ${id}::uuid FOR UPDATE`;
            if (!profile) return null;

            const user = await transaction.user.update({ where: { id }, data: { image } });
            return { user, previousImage: profile.image };
        });
    },

    async findCommittedImage(id: string) {
        // A locking read waits for any earlier avatar write that may still be committing.
        const [profile] = await prisma.$queryRaw<{ image: string | null }[]>`
            SELECT "image" FROM "User" WHERE "id" = ${id}::uuid FOR UPDATE`;
        return profile?.image ?? null;
    },
};
