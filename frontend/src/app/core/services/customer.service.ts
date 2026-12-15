import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../environment';
import { UserProfile } from '../models/api.model';

@Injectable({ providedIn: 'root' })
export class CustomerService {
  private readonly http = inject(HttpClient);
  private readonly profileUrl = `${environment.apiBaseUrl}/client/users/me`;
  readonly profile = signal<UserProfile | null>(null);

  getProfile(): Observable<UserProfile> {
    return this.http.get<UserProfile>(this.profileUrl).pipe(
      tap((profile) => this.profile.set(profile)),
    );
  }

  updateProfile(profile: Pick<UserProfile, 'displayName' | 'phone' | 'address'>): Observable<UserProfile> {
    return this.http.patch<UserProfile>(this.profileUrl, profile).pipe(
      tap((updatedProfile) => this.profile.set(updatedProfile)),
    );
  }

  uploadAvatar(file: File): Observable<UserProfile> {
    const body = new FormData();
    body.append('avatar', file);
    return this.http.put<UserProfile>(`${this.profileUrl}/avatar`, body).pipe(
      tap((profile) => this.profile.set(profile)),
    );
  }

  removeAvatar(): Observable<UserProfile> {
    return this.http.delete<UserProfile>(`${this.profileUrl}/avatar`).pipe(
      tap((profile) => this.profile.set(profile)),
    );
  }
}
