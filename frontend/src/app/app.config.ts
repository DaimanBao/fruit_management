import { ApplicationConfig, inject, provideAppInitializer } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { catchError, firstValueFrom, of } from 'rxjs';
import { apiResponseInterceptor } from './core/interceptors/api-response.interceptor';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { AuthRefreshService } from './core/services/auth-refresh.service';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor, apiResponseInterceptor])),
    provideAppInitializer(() =>
      firstValueFrom(
        inject(AuthRefreshService).refresh('CLIENT', true).pipe(catchError(() => of(void 0))),
      ),
    ),
  ],
};