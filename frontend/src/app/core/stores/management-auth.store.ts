import { computed, Injectable, signal } from '@angular/core';
import { AccessAccount } from '../models/api.model';
import { identityFromAccessToken, SessionIdentity } from './session-token';

@Injectable({ providedIn: 'root' })
export class ManagementAuthStore {
  private readonly session = signal<{ accessToken: string; identity: SessionIdentity } | null>(null);

  readonly identity = computed(() => this.session()?.identity ?? null);
  readonly accessToken = computed(() => this.session()?.accessToken ?? null);
  readonly isAuthenticated = computed(() => this.session() !== null);

  signIn(accessToken: string, account?: AccessAccount): boolean {
    const identity = identityFromAccessToken(accessToken, 'MANAGEMENT', account?.username);
    if (
      !identity
      || (account && (
        (account.role !== 'STAFF' && account.role !== 'ADMIN')
        || account.userId !== identity.userId
      ))
    ) {
      this.signOut();
      return false;
    }
    this.session.set({ accessToken, identity });
    return true;
  }

  signOut(): void {
    this.session.set(null);
  }
}
