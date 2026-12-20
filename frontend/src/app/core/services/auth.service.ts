import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../environment';
import { AccessResponse, OtpChallenge } from '../models/api.model';
import { ClientAuthStore } from '../stores/client-auth.store';
import { ManagementAuthStore } from '../stores/management-auth.store';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly clientStore = inject(ClientAuthStore);
  private readonly managementStore = inject(ManagementAuthStore);
  private readonly clientUrl = `${environment.apiBaseUrl}/client/auth`;
  private readonly managementUrl = `${environment.apiBaseUrl}/management/auth`;

  loginClient(username: string, password: string): Observable<AccessResponse> {
    return this.http.post<AccessResponse>(`${this.clientUrl}/login`, { username, password }).pipe(
      tap((response) => {
        if (!this.clientStore.signIn(response.accessToken, response.account)) {
          throw new Error('Client login returned a token for the wrong session namespace');
        }
      }),
    );
  }

  loginWithGoogle(idToken: string): Observable<AccessResponse> {
    return this.http.post<AccessResponse>(`${this.clientUrl}/google`, { idToken }).pipe(
      tap((response) => {
        if (!this.clientStore.signIn(response.accessToken, response.account)) {
          throw new Error('Google login returned a token for the wrong session namespace');
        }
      }),
    );
  }

  loginManagement(username: string, password: string): Observable<AccessResponse> {
    return this.http.post<AccessResponse>(`${this.managementUrl}/login`, { username, password }).pipe(
      tap((response) => {
        if (!this.managementStore.signIn(response.accessToken, response.account)) {
          throw new Error('Management login returned a token for the wrong session namespace');
        }
      }),
    );
  }

  requestRegistrationOtp(username: string, email: string): Observable<OtpChallenge> {
    return this.http.post<OtpChallenge>(`${this.clientUrl}/register/otp`, { username, email });
  }

  register(input: {
    challengeId: string;
    otp: string;
    username: string;
    password: string;
    displayName: string;
    email: string;
  }): Observable<{ userId: string; username: string }> {
    return this.http.post<{ userId: string; username: string }>(`${this.clientUrl}/register`, input);
  }

  changeClientPassword(currentPassword: string, newPassword: string): Observable<unknown> {
    return this.http.post(`${this.clientUrl}/password/change`, { currentPassword, newPassword });
  }

  requestForgotPasswordOtp(email: string): Observable<OtpChallenge> {
    return this.http.post<OtpChallenge>(`${this.clientUrl}/password/forgot/otp`, { email });
  }

  verifyForgotPassword(challengeId: string, otp: string, newPassword: string): Observable<unknown> {
    return this.http.post(`${this.clientUrl}/password/forgot/verify`, { challengeId, otp, newPassword });
  }

  logoutClient(): Observable<unknown> {
    return this.http.post(`${this.clientUrl}/logout`, {}).pipe(
      tap(() => this.clientStore.signOut()),
    );
  }

  logoutManagement(): Observable<unknown> {
    return this.http.post(`${this.managementUrl}/logout`, {}).pipe(
      tap(() => this.managementStore.signOut()),
    );
  }
}
