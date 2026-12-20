import { AppError } from "@fruit-management/shared";
import type { Account, Role } from "../generated/prisma/client";

export type SessionType = "CLIENT" | "MANAGEMENT";

export const sessions = {
    CLIENT: { roles: ["CUSTOMER"], cookie: "client_refresh_token", path: "/api/client/auth" },
    MANAGEMENT: { roles: ["STAFF", "ADMIN"], cookie: "management_refresh_token", path: "/api/management/auth" },
} satisfies Record<SessionType, { roles: Role[]; cookie: string; path: string }>;

export function roleAllowed(role: Role, sessionType: SessionType): boolean {
    const roles: readonly Role[] = sessions[sessionType].roles;
    return roles.includes(role);
}

export function accountEligible(account: Pick<Account, "isActive" | "deletedAt" | "role">, sessionType: SessionType) {
    return account.isActive && !account.deletedAt && roleAllowed(account.role, sessionType);
}

export function requireEligibleAccount(account: Account, sessionType: SessionType): void {
    if (!account.isActive || account.deletedAt) throw new AppError(403, "ACCOUNT_INACTIVE", "Account is inactive");
    if (!roleAllowed(account.role, sessionType)) throw new AppError(403, "FORBIDDEN", "Account role is not permitted");
}
