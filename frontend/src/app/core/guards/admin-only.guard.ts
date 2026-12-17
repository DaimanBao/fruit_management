import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ManagementAuthStore } from '../stores/management-auth.store';

export const adminOnlyGuard: CanActivateFn = () => {
  const store = inject(ManagementAuthStore);
  const router = inject(Router);
  return store.identity()?.role === 'ADMIN'
    ? true
    : router.createUrlTree(['/management/dashboard']);
};
