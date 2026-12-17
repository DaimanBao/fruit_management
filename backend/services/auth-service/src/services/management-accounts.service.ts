import { AppError, createPagination, hasPrismaErrorCode } from "@fruit-management/shared";
import { randomUUID } from "node:crypto";
import { createUser, findUser, findUserByEmail, findUsersBatch, updateUserProfile } from "../clients/user.client";
import prisma from "../config/prisma";
import type { Role } from "../generated/prisma/client";
import { accountByUsername } from "../repositories/auth.repository";
import { hashPassword } from "./password.service";
import type {
    AccountListQuery,
    CreateStaffInput,
    UpdateStaffInput,
} from "../validators/management-accounts.validator";

function accountNotFound(): AppError {
    return new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found");
}

function formatAccountRow(
    account: { id: string; userId: string; username: string | null; role: Role; isActive: boolean; createdAt: Date },
    profile?: {
        displayName: string;
        phone: string | null;
        email: string | null;
        address: string | null;
        image: string | null;
    } | null,
) {
    return {
        id: account.id,
        userId: account.userId,
        username: account.username,
        role: account.role,
        isActive: account.isActive,
        status: account.isActive ? "ACTIVE" as const : "BANNED" as const,
        createdAt: account.createdAt,
        displayName: profile?.displayName ?? "",
        phone: profile?.phone ?? null,
        email: profile?.email ?? null,
        address: profile?.address ?? null,
        image: profile?.image ?? null,
    };
}

async function findActiveRoleAccount(userId: string, role: "STAFF" | "CUSTOMER") {
    const account = await prisma.account.findFirst({
        where: { userId, role, deletedAt: null },
    });
    if (!account) throw accountNotFound();
    return account;
}

export const managementAccountsService = {
    async listByRole(role: "STAFF" | "CUSTOMER", query: AccountListQuery, requestId?: string) {
        const accounts = await prisma.account.findMany({
            where: { role, deletedAt: null },
            orderBy: [{ createdAt: "desc" }, { id: "asc" }],
            select: { id: true, userId: true, username: true, role: true, isActive: true, createdAt: true },
        });
        const profiles = await findUsersBatch(accounts.map((a) => a.userId), requestId);
        const profileMap = new Map(profiles.map((p) => [p.id, p]));

        const keyword = query.search?.trim().toLowerCase() ?? "";
        const merged = accounts
            .map((account) => formatAccountRow(account, profileMap.get(account.userId)))
            .filter((row) => {
                if (!keyword) return true;
                return [row.username, row.displayName, row.email, row.phone]
                    .some((value) => value?.toLowerCase().includes(keyword));
            });

        const totalItems = merged.length;
        const start = (query.page - 1) * query.limit;
        const data = merged.slice(start, start + query.limit);
        return {
            data,
            pagination: createPagination(query.page, query.limit, totalItems),
        };
    },

    async createStaff(input: CreateStaffInput, requestId?: string) {
        const existingUsername = await accountByUsername(input.username);
        if (existingUsername) {
            throw new AppError(409, "USERNAME_ALREADY_EXISTS", "Username is already taken");
        }
        if (input.email) {
            const existingEmail = await findUserByEmail(input.email, requestId);
            if (existingEmail) {
                throw new AppError(409, "EMAIL_ALREADY_EXISTS", "Email is already assigned to another user");
            }
        }

        const passwordHash = await hashPassword(input.password);
        const accountId = randomUUID();
        const userId = randomUUID();

        const profile = await createUser({
            id: userId,
            displayName: input.fullName,
            phone: input.phone ?? null,
            email: input.email ?? null,
        }, requestId);

        try {
            const account = await prisma.account.create({
                data: {
                    id: accountId,
                    userId,
                    username: input.username,
                    passwordHash,
                    role: "STAFF",
                    isActive: true,
                },
            });
            return formatAccountRow(account, profile);
        } catch (error) {
            if (hasPrismaErrorCode(error, "P2002")) {
                throw new AppError(409, "USERNAME_ALREADY_EXISTS", "Username is already taken");
            }
            throw error;
        }
    },

    async updateStaff(userId: string, input: UpdateStaffInput, requestId?: string) {
        const account = await findActiveRoleAccount(userId, "STAFF");
        const profile = await updateUserProfile(
            userId,
            {
                ...(input.fullName !== undefined ? { displayName: input.fullName } : {}),
                ...(input.phone !== undefined ? { phone: input.phone } : {}),
                ...(input.email !== undefined ? { email: input.email } : {}),
                ...(input.address !== undefined ? { address: input.address } : {}),
            },
            requestId,
        );
        return formatAccountRow(account, profile);
    },

    async resetStaffPassword(userId: string, newPassword: string) {
        const account = await findActiveRoleAccount(userId, "STAFF");
        const passwordHash = await hashPassword(newPassword);
        const now = new Date();
        await prisma.$transaction([
            prisma.account.update({ where: { id: account.id }, data: { passwordHash } }),
            prisma.refreshToken.updateMany({
                where: { accountId: account.id, revokedAt: null },
                data: { revokedAt: now },
            }),
        ]);
    },

    async setBanStatus(userId: string, expectedRole: "STAFF" | "CUSTOMER", banned: boolean, requestId?: string) {
        const account = await findActiveRoleAccount(userId, expectedRole);
        const now = new Date();
        const updated = await prisma.$transaction(async (transaction) => {
            const nextAccount = await transaction.account.update({
                where: { id: account.id },
                data: { isActive: !banned },
            });
            if (banned) {
                await transaction.refreshToken.updateMany({
                    where: { accountId: account.id, revokedAt: null },
                    data: { revokedAt: now },
                });
            }
            return nextAccount;
        });
        const profile = await findUser(userId, requestId);
        return formatAccountRow(updated, profile);
    },

    async deleteStaff(userId: string) {
        const account = await findActiveRoleAccount(userId, "STAFF");
        const now = new Date();
        await prisma.$transaction([
            prisma.account.update({
                where: { id: account.id },
                data: { isActive: false, deletedAt: now },
            }),
            prisma.refreshToken.updateMany({
                where: { accountId: account.id, revokedAt: null },
                data: { revokedAt: now },
            }),
        ]);
    },
};
