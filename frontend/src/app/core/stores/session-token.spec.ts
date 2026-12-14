import { identityFromAccessToken } from './session-token';

function tokenFor(sessionType: string, role: string): string {
  const claims = btoa(JSON.stringify({
    userId: '4df7450d-4881-4d12-8d5f-ae74840ee0f3',
    sessionType,
    role,
  })).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `header.${claims}.signature`;
}

describe('identityFromAccessToken', () => {
  it('accepts a customer token only in the client namespace', () => {
    const identity = identityFromAccessToken(tokenFor('CLIENT', 'CUSTOMER'), 'CLIENT', 'customer01');

    expect(identity).toEqual({
      userId: '4df7450d-4881-4d12-8d5f-ae74840ee0f3',
      username: 'customer01',
      role: 'CUSTOMER',
    });
    expect(identityFromAccessToken(tokenFor('CLIENT', 'CUSTOMER'), 'MANAGEMENT')).toBeNull();
  });

  it('rejects a customer role in a management token', () => {
    expect(identityFromAccessToken(tokenFor('MANAGEMENT', 'CUSTOMER'), 'MANAGEMENT')).toBeNull();
  });

  it('accepts staff and admin management roles', () => {
    expect(identityFromAccessToken(tokenFor('MANAGEMENT', 'STAFF'), 'MANAGEMENT')?.role).toBe('STAFF');
    expect(identityFromAccessToken(tokenFor('MANAGEMENT', 'ADMIN'), 'MANAGEMENT')?.role).toBe('ADMIN');
  });
});
