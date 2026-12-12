import type { User } from "../generated/prisma/client";

export interface UserResponse {
    id: string;
    displayName: string;
    email: string | null;
    phone: string | null;
    address: string | null;
    image: string | null;
    createdAt: string;
    updatedAt: string;
}

export function toUserResponse(user: User): UserResponse {
    return {
        id: user.id,
        displayName: user.displayName,
        email: user.email,
        phone: user.phone,
        address: user.address,
        image: user.image,
        createdAt: user.createdAt.toISOString(),
        updatedAt: user.updatedAt.toISOString(),
    };
}
