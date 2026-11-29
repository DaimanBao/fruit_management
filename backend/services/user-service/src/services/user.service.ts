import { AppError } from "@fruit-management/shared";
import { toUserResponse } from "../dtos/user.dto";
import { Prisma } from "../generated/prisma/client";
import { userRepository } from "../repositories/user.repository";
import type { CreateUserInput, ProfileUpdateInput, UserListQuery } from "../validators/user.validator";

export function userNotFound(): AppError {
    return new AppError(404, "USER_NOT_FOUND", "User not found");
}

function isPrismaError(error: unknown, code: string): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

async function updateProfileFields(id: string, fields: ProfileUpdateInput & { phone?: string; email?: string | null }) {
    try {
        return toUserResponse(await userRepository.update(id, fields));
    } catch (error) {
        if (isPrismaError(error, "P2025")) throw userNotFound();
        // These updates cannot change the primary key. Email is the only other unique field.
        if (typeof fields.email === "string" && isPrismaError(error, "P2002")) {
            throw new AppError(409, "EMAIL_ALREADY_EXISTS", "Email is already assigned to another user");
        }
        throw error;
    }
}

export const userService = {
    async create(input: CreateUserInput) {
        try {
            return toUserResponse(await userRepository.create(input));
        } catch (error) {
            if (isPrismaError(error, "P2002")) {
                throw new AppError(409, "USER_ALREADY_EXISTS", "User already exists");
            }
            throw error;
        }
    },

    async getById(id: string) {
        const user = await userRepository.findById(id);
        if (!user) throw userNotFound();
        return toUserResponse(user);
    },

    async getByEmail(email: string) {
        const user = await userRepository.findByEmail(email);
        if (!user) throw userNotFound();
        return toUserResponse(user);
    },

    updateProfile: (id: string, fields: ProfileUpdateInput) => updateProfileFields(id, fields),
    updateVerifiedPhone: (id: string, phone: string) => updateProfileFields(id, { phone }),
    updateVerifiedEmail: (id: string, email: string) => updateProfileFields(id, { email }),
    removeEmail: (id: string) => updateProfileFields(id, { email: null }),

    async listCustomers(customerIds: readonly string[], query: UserListQuery) {
        const { users, totalItems } = await userRepository.listCustomers(customerIds, query);
        return {
            data: users.map(toUserResponse),
            pagination: {
                page: query.page,
                limit: query.limit,
                totalItems,
                totalPages: Math.ceil(totalItems / query.limit),
            },
        };
    },
};
