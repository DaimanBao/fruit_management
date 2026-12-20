import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthRefreshService } from '../services/auth-refresh.service';
import { ManagementAuthStore } from '../stores/management-auth.store';
import { inject } from '@angular/core';

export const managementAuthGuard: CanActivateFn = () => {
  const store = inject(ManagementAuthStore);
  const router = inject(Router);
  if (store.isAuthenticated()) return true;

  return inject(AuthRefreshService).refresh('MANAGEMENT').pipe(
    map(() => true),
    catchError(() => of(router.createUrlTree(['/management/login']))),
  );
};
