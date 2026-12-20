import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../../core/services/auth.service';
import { CustomerService } from '../../../../core/services/customer.service';
import { UserProfile } from '../../../../core/models/api.model';
import { apiErrorMessage } from '../../../../core/errors/api-error-message';
import { ConfirmService } from '../../../../core/services/confirm.service';
import { finalize } from 'rxjs';

@Component({
  selector: 'app-customer-profile-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './customer-profile-page.html',
  styleUrl: './customer-profile-page.scss',
})
export class CustomerProfilePageComponent implements OnInit {
  private readonly customers = inject(CustomerService);
  private readonly auth = inject(AuthService);
  private readonly confirmations = inject(ConfirmService);

  readonly profile = signal<UserProfile | null>(null);
  profileForm = { displayName: '', phone: '', address: '' };
  password = { currentPassword: '', newPassword: '', confirmPassword: '' };
  readonly successMessage = signal('');
  readonly errorMessage = signal('');
  readonly isLoading = signal(true);
  readonly isSaving = signal(false);

  ngOnInit(): void {
    this.loadProfile();
  }

  loadProfile(): void {
    this.customers.getProfile().pipe(
      finalize(() => this.isLoading.set(false)),
    ).subscribe({
      next: (profile) => {
        this.profile.set(profile);
        this.profileForm = {
          displayName: profile.displayName,
          phone: profile.phone ?? '',
          address: profile.address ?? '',
        };
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  saveProfile(): void {
    if (!this.profile()) return;
    this.isSaving.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.customers.updateProfile({
      displayName: this.profileForm.displayName,
      phone: this.profileForm.phone,
      address: this.profileForm.address,
    }).pipe(finalize(() => this.isSaving.set(false))).subscribe({
      next: (profile) => {
        this.profile.set(profile);
        this.profileForm = {
          displayName: profile.displayName,
          phone: profile.phone ?? '',
          address: profile.address ?? '',
        };
        this.successMessage.set('Thông tin cá nhân đã được cập nhật.');
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  changePassword(): void {
    if (this.password.newPassword !== this.password.confirmPassword) {
      this.errorMessage.set('Mật khẩu xác nhận chưa khớp.');
      return;
    }
    this.isSaving.set(true);
    this.auth.changeClientPassword(this.password.currentPassword, this.password.newPassword).pipe(
      finalize(() => this.isSaving.set(false)),
    ).subscribe({
      next: () => {
        this.password = { currentPassword: '', newPassword: '', confirmPassword: '' };
        this.successMessage.set('Mật khẩu đã được cập nhật.');
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  updateAvatar(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file || !this.profile()) return;
    this.isSaving.set(true);
    this.customers.uploadAvatar(file).pipe(
      finalize(() => this.isSaving.set(false)),
    ).subscribe({
      next: (profile) => {
        this.profile.set(profile);
        this.successMessage.set('Ảnh đại diện đã được cập nhật.');
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async removeAvatar(): Promise<void> {
    const confirmed = await this.confirmations.confirm({
      title: 'Gỡ ảnh đại diện?',
      message: 'Ảnh hiện tại sẽ bị xóa khỏi hồ sơ của bạn.',
      confirmLabel: 'Gỡ ảnh',
      tone: 'danger',
    });
    if (!confirmed) return;

    this.isSaving.set(true);
    this.customers.removeAvatar().pipe(
      finalize(() => this.isSaving.set(false)),
    ).subscribe({
      next: (profile) => {
        this.profile.set(profile);
        this.successMessage.set('Ảnh đại diện đã được gỡ.');
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }
}
