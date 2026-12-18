import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/services/auth.service';
import { apiErrorMessage } from '../../../../core/errors/api-error-message';
import { finalize } from 'rxjs';

@Component({
  selector: 'app-management-login-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <main class="management-login">
      <div class="management-login__brand">Fruit Store <span>· Quản trị</span></div>
      <h1>Đăng nhập điều hành</h1>
      <p>Dành cho nhân viên và quản trị viên.</p>
      @if (errorMessage()) { <div class="alert alert-warning" role="alert">{{ errorMessage() }}</div> }
      <form class="vstack gap-3" (ngSubmit)="login()">
        <label class="form-label">Tên đăng nhập
          <input class="form-control" name="username" [(ngModel)]="username" autocomplete="username" required>
        </label>
        <label class="form-label">Mật khẩu
          <div class="password-field">
            <input class="form-control" name="password" [(ngModel)]="password" [type]="showPassword() ? 'text' : 'password'" autocomplete="current-password" required>
            <button type="button" class="password-toggle" (click)="showPassword.set(!showPassword())" [attr.aria-label]="showPassword() ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'">
              @if (showPassword()) {
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 20C7 20 2.73 16.11 1 12c.74-1.76 1.87-3.36 3.29-4.66M9.9 4.24A10.94 10.94 0 0 1 12 4c5 0 9.27 3.89 11 8a11.05 11.05 0 0 1-2.16 3.34M1 1l22 22"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/></svg>
              } @else {
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
              }
            </button>
          </div>
        </label>
        <button class="btn btn-market" [disabled]="isLoading()" type="submit">
          {{ isLoading() ? 'Đang xác thực…' : 'Đăng nhập' }}
        </button>
      </form>
      <a routerLink="/" class="text-link">Về cửa hàng</a>
    </main>
  `,
  styles: [`
    .management-login { width: min(100% - 2rem, 440px); margin: clamp(2rem, 9vh, 5rem) auto; padding: clamp(1.4rem, 5vw, 2.25rem); background: white; border: 1px solid var(--line); border-radius: 1.15rem; box-shadow: 0 1rem 2.8rem rgb(28 45 34 / 8%); }
    .management-login h1 { margin: 1.25rem 0 .4rem; color: var(--leaf-deep); font-size: 1.8rem; }
    .management-login__brand { color: var(--leaf); font-weight: 700; }
    .management-login__brand span, .management-login > p { color: var(--muted); font-weight: 400; }
    .management-login .form-label { display: grid; gap: .4rem; }
    .management-login .form-control { min-height: 2.9rem; }
    .password-field { position: relative; display: flex; align-items: center; }
    .password-field .form-control { padding-right: 2.75rem; width: 100%; }
    .password-toggle { position: absolute; right: .65rem; border: 0; background: transparent; color: var(--muted); cursor: pointer; display: inline-flex; padding: .25rem; }
    .management-login .btn-market { width: 100%; min-height: 3rem; }
    .management-login > .text-link { display: inline-block; margin-top: 1.5rem; }
  `],
})
export class ManagementLoginPageComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  username = '';
  password = '';
  readonly isLoading = signal(false);
  readonly errorMessage = signal('');
  readonly showPassword = signal(false);

  login(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.auth.loginManagement(this.username, this.password).pipe(
      finalize(() => this.isLoading.set(false)),
    ).subscribe({
      next: () => void this.router.navigate(['/management/dashboard']),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }
}
