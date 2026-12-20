import { HttpBackend, HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, map, shareReplay, tap, throwError } from 'rxjs';
import { environment } from '../environment';
import { AccessResponse } from '../models/api.model';
import { ClientAuthStore } from '../stores/client-auth.store';
import { ManagementAuthStore } from '../stores/management-auth.store';
import { SessionType } from '../stores/session-token';

interface RefreshEnvelope {
  success: true;
  data: AccessResponse;
}

@Injectable({ providedIn: 'root' })
export class AuthRefreshService {
  private readonly http = new HttpClient(inject(HttpBackend));
  private readonly clientStore = inject(ClientAuthStore);
  private readonly managementStore = inject(ManagementAuthStore);
  private readonly router = inject(Router);
  private clientRefresh: Observable<void> | null = null;
  private managementRefresh: Observable<void> | null = null;

  refresh(sessionType: SessionType, silent = false): Observable<void> {
    const current = sessionType === 'CLIENT' ? this.clientRefresh : this.managementRefresh;
    if (current) return current;

    const request = this.http.post<RefreshEnvelope>(
      `${environment.apiBaseUrl}/${sessionType === 'CLIENT' ? 'client' : 'management'}/auth/refresh`,
      {},
      { withCredentials: true },
    ).pipe(
      tap(({ data }) => {
        const accepted = sessionType === 'CLIENT'
          ? this.clientStore.signIn(data.accessToken)
          : this.managementStore.signIn(data.accessToken);
        if (!accepted) throw new Error('Refresh returned a token for the wrong session namespace');
      }),
      map(() => undefined),
      catchError((error: unknown) => {
        if (sessionType === 'CLIENT') {
          this.clientStore.signOut();
          if (!silent) void this.router.navigate(['/auth']);
        } else {
          this.managementStore.signOut();
          if (!silent) void this.router.navigate(['/management/login']);
        }
        return throwError(() => error);
      }),
      finalize(() => {
        if (sessionType === 'CLIENT') this.clientRefresh = null;
        else this.managementRefresh = null;
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    if (sessionType === 'CLIENT') this.clientRefresh = request;
    else this.managementRefresh = request;
    return request;
  }
}
