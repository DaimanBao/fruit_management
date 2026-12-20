import { HttpContextToken, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { environment } from '../environment';
import { AuthRefreshService } from '../services/auth-refresh.service';
import { ClientAuthStore } from '../stores/client-auth.store';
import { ManagementAuthStore } from '../stores/management-auth.store';
import { SessionType } from '../stores/session-token';

const authRetried = new HttpContextToken<boolean>(() => false);

function sessionForUrl(url: string): SessionType | null {
  if (!url.startsWith(environment.apiBaseUrl)) return null;
  if (url.includes('/api/client/')) return 'CLIENT';
  if (url.includes('/api/management/')) return 'MANAGEMENT';
  return null;
}

function isAuthEndpoint(url: string): boolean {
  return /\/auth\/(login|register(?:\/otp)?|refresh|logout|google|password\/forgot\/(?:otp|verify))(?:\?|$)/.test(url);
}

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const sessionType = sessionForUrl(request.url);
  if (!sessionType) return next(request);

  const clientStore = inject(ClientAuthStore);
  const managementStore = inject(ManagementAuthStore);
  const refresh = inject(AuthRefreshService);
  const store = sessionType === 'CLIENT' ? clientStore : managementStore;
  const authorizedRequest = request.clone({
    withCredentials: true,
    headers: store.accessToken()
      ? request.headers.set('Authorization', `Bearer ${store.accessToken()}`)
      : request.headers.delete('Authorization'),
  });

  return next(authorizedRequest).pipe(
    catchError((error: unknown) => {
      if (
        !(error instanceof HttpErrorResponse)
        || error.status !== 401
        || request.context.get(authRetried)
        || isAuthEndpoint(request.url)
      ) {
        return throwError(() => error);
      }

      return refresh.refresh(sessionType).pipe(
        switchMap(() => {
          const token = store.accessToken();
          if (!token) return throwError(() => error);
          return next(request.clone({
            withCredentials: true,
            setHeaders: { Authorization: `Bearer ${token}` },
            context: request.context.set(authRetried, true),
          }));
        }),
      );
    }),
  );
};
