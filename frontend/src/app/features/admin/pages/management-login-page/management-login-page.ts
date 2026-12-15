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
          <input class="form-control" name="password" [(ngModel)]="password" type="password" autocomplete="current-password" required>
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
