import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, ElementRef, NgZone, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { environment } from '../../../../core/environment';
import { AuthService } from '../../../../core/services/auth.service';
import { OtpChallenge } from '../../../../core/models/api.model';
import { apiErrorMessage } from '../../../../core/errors/api-error-message';
import { finalize } from 'rxjs';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: { theme?: string; size?: string; width?: number; text?: string; locale?: string },
          ) => void;
        };
      };
    };
  }
}

@Component({
  selector: 'app-auth-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './auth-page.html',
  styleUrl: './auth-page.scss',
})
export class AuthPageComponent implements AfterViewInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly ngZone = inject(NgZone);

  @ViewChild('googleBtnContainer') googleBtnContainer?: ElementRef<HTMLDivElement>;
  readonly hasGoogleClientId = Boolean(environment.googleClientId?.trim());
  private googleInitialized = false;

  readonly activeTab = signal<'login' | 'register' | 'forgot'>('login');
  readonly isLoading = signal(false);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  readonly challenge = signal<OtpChallenge | null>(null);
  readonly forgotChallenge = signal<OtpChallenge | null>(null);
  readonly showLoginPassword = signal(false);
  readonly showRegisterPassword = signal(false);
  readonly showForgotPassword = signal(false);
  loginData = { username: '', password: '' };
  forgotData = {
    email: '',
    otp: '',
    newPassword: '',
    confirmPassword: '',
  };
  registerData = {
    username: '',
    email: '',
    displayName: '',
    password: '',
    confirmPassword: '',
    otp: '',
  };

  ngAfterViewInit(): void {
    this.renderGoogleButton();
  }

  switchTab(tab: 'login' | 'register' | 'forgot'): void {
    this.activeTab.set(tab);
    this.errorMessage.set('');
    this.successMessage.set('');
    if (tab !== 'forgot') {
      setTimeout(() => this.renderGoogleButton(), 0);
    }
  }

  onMissingGoogleConfig(): void {
    this.errorMessage.set('Chưa cấu hình GOOGLE_CLIENT_ID trong environment.');
  }

  private renderGoogleButton(attempt = 0): void {
    if (!this.hasGoogleClientId || this.activeTab() === 'forgot') {
      return;
    }
    const container = this.googleBtnContainer?.nativeElement;
    const googleId = window.google?.accounts?.id;
    if (!container || !googleId) {
      if (attempt < 15) {
        setTimeout(() => this.renderGoogleButton(attempt + 1), 200);
      }
      return;
    }
    if (!this.googleInitialized) {
      googleId.initialize({
        client_id: environment.googleClientId.trim(),
        callback: (response) => {
          this.ngZone.run(() => this.handleGoogleCredential(response.credential));
        },
      });
      this.googleInitialized = true;
    }
    container.innerHTML = '';
    googleId.renderButton(container, {
      theme: 'outline',
      size: 'large',
      width: 340,
      text: 'continue_with',
      locale: 'vi',
    });
  }

  private handleGoogleCredential(credential?: string): void {
    if (!credential) {
      this.errorMessage.set('Không nhận được thông tin xác thực từ Google.');
      return;
    }
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.auth.loginWithGoogle(credential).pipe(
      finalize(() => this.isLoading.set(false)),
    ).subscribe({
      next: () => void this.router.navigate(['/']),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  requestForgotOtp(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.auth.requestForgotPasswordOtp(this.forgotData.email.trim()).pipe(
      finalize(() => this.isLoading.set(false)),
    ).subscribe({
      next: (challenge) => {
        this.forgotChallenge.set(challenge);
        this.successMessage.set('Mã OTP đã được gửi tới email của bạn.');
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  onResetPassword(): void {
    const challenge = this.forgotChallenge();
    if (!challenge) {
      this.requestForgotOtp();
      return;
    }
    if (this.forgotData.newPassword !== this.forgotData.confirmPassword) {
      this.errorMessage.set('Mật khẩu nhập lại chưa khớp.');
      return;
    }
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.auth.verifyForgotPassword(challenge.challengeId, this.forgotData.otp.trim(), this.forgotData.newPassword).pipe(
      finalize(() => this.isLoading.set(false)),
    ).subscribe({
      next: () => {
        this.forgotChallenge.set(null);
        this.forgotData = { email: '', otp: '', newPassword: '', confirmPassword: '' };
        this.activeTab.set('login');
        this.successMessage.set('Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại.');
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  onLogin(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.auth.loginClient(this.loginData.username, this.loginData.password).pipe(
      finalize(() => this.isLoading.set(false)),
    ).subscribe({
      next: () => void this.router.navigate(['/']),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  requestOtp(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.auth.requestRegistrationOtp(this.registerData.username, this.registerData.email).pipe(
      finalize(() => this.isLoading.set(false)),
    ).subscribe({
      next: (challenge) => {
        this.challenge.set(challenge);
        this.successMessage.set('Mã xác thực đã được gửi đến email của bạn.');
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  onRegister(): void {
    const challenge = this.challenge();
    if (!challenge) {
      this.requestOtp();
      return;
    }
    if (this.registerData.password !== this.registerData.confirmPassword) {
      this.errorMessage.set('Mật khẩu xác nhận chưa khớp.');
      return;
    }
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.auth.register({
      challengeId: challenge.challengeId,
      otp: this.registerData.otp,
      username: this.registerData.username,
      password: this.registerData.password,
      displayName: this.registerData.displayName,
      email: this.registerData.email,
    }).pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: () => {
        this.challenge.set(null);
        this.activeTab.set('login');
        this.successMessage.set('Tài khoản đã được tạo. Đăng nhập để tiếp tục.');
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }
}
