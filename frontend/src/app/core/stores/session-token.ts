export type SessionType = 'CLIENT' | 'MANAGEMENT';
export type SessionRole = 'CUSTOMER' | 'STAFF' | 'ADMIN';

export interface SessionIdentity {
  userId: string;
  username: string;
  role: SessionRole;
}

interface AccessTokenClaims {
  userId?: unknown;
  role?: unknown;
  sessionType?: unknown;
}

const allowedRoles: Record<SessionType, SessionRole[]> = {
  CLIENT: ['CUSTOMER'],
  MANAGEMENT: ['STAFF', 'ADMIN'],
};

export function identityFromAccessToken(
  token: string,
  sessionType: SessionType,
  username = '',
): SessionIdentity | null {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const decoded = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '='));
    const claims = JSON.parse(decoded) as AccessTokenClaims;
    if (
      typeof claims.userId !== 'string'
      || claims.sessionType !== sessionType
      || typeof claims.role !== 'string'
      || !allowedRoles[sessionType].includes(claims.role as SessionRole)
    ) {
      return null;
    }

    return {
      userId: claims.userId,
      username,
      role: claims.role as SessionRole,
    };
  } catch {
    return null;
  }
}
