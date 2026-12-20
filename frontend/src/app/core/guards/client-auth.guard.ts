import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthRefreshService } from '../services/auth-refresh.service';
import { ClientAuthStore } from '../stores/client-auth.store';
import { inject } from '@angular/core';

export const clientAuthGuard: CanActivateFn = () => {
  const store = inject(ClientAuthStore);
  const router = inject(Router);
  if (store.isAuthenticated()) return true;

  return inject(AuthRefreshService).refresh('CLIENT').pipe(
    map(() => true),
    catchError(() => of(router.createUrlTree(['/auth']))),
  );
};
