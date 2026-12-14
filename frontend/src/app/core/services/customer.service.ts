import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../environment';
import { UserProfile } from '../models/api.model';

@Injectable({ providedIn: 'root' })
export class CustomerService {
  private readonly http = inject(HttpClient);
  private readonly profileUrl = `${environment.apiBaseUrl}/client/users/me`;

  getProfile(): Observable<UserProfile> {
    return this.http.get<UserProfile>(this.profileUrl);
  }

  updateProfile(profile: Pick<UserProfile, 'displayName' | 'phone' | 'address'>): Observable<UserProfile> {
    return this.http.patch<UserProfile>(this.profileUrl, profile);
  }

  uploadAvatar(file: File): Observable<UserProfile> {
    const body = new FormData();
    body.append('avatar', file);
    return this.http.put<UserProfile>(`${this.profileUrl}/avatar`, body);
  }

  removeAvatar(): Observable<UserProfile> {
    return this.http.delete<UserProfile>(`${this.profileUrl}/avatar`);
  }
}
