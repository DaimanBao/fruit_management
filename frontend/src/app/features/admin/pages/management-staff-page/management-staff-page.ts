import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ManagementDrawerComponent } from '../../../../core/components/management-drawer/management-drawer';
import { apiErrorMessage } from '../../../../core/errors/api-error-message';
import { ManagementAccount } from '../../../../core/models/management.model';
import { ConfirmService } from '../../../../core/services/confirm.service';
import { ManagementApiService } from '../../../../core/services/management-api.service';

type StaffDrawerMode = 'create' | 'edit' | 'password' | null;

@Component({
  selector: 'app-management-staff-page',
  standalone: true,
  imports: [CommonModule, FormsModule, ManagementDrawerComponent],
  templateUrl: './management-staff-page.html',
  styleUrl: './management-staff-page.scss',
})
export class ManagementStaffPageComponent implements OnInit {
  private readonly management = inject(ManagementApiService);
  private readonly confirmations = inject(ConfirmService);

  readonly staffList = signal<ManagementAccount[]>([]);
  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  readonly drawerMode = signal<StaffDrawerMode>(null);
  search = '';

  createForm = { username: '', password: '', fullName: '', phone: '', email: '' };
  editForm = { userId: '', username: '', fullName: '', phone: '', email: '', address: '' };
  passwordForm = { userId: '', username: '', fullName: '', newPassword: '', confirmPassword: '' };

  ngOnInit(): void {
    this.loadStaff();
  }

  loadStaff(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.management.staffList(this.search.trim()).pipe(
      finalize(() => this.isLoading.set(false)),
    ).subscribe({
      next: (result) => this.staffList.set(result.items),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  openCreate(): void {
    this.errorMessage.set('');
    this.successMessage.set('');
    this.createForm = { username: '', password: '', fullName: '', phone: '', email: '' };
    this.drawerMode.set('create');
  }

  openEdit(staff: ManagementAccount): void {
    this.errorMessage.set('');
    this.successMessage.set('');
    this.editForm = {
      userId: staff.userId,
      username: staff.username ?? '',
      fullName: staff.displayName,
      phone: staff.phone ?? '',
      email: staff.email ?? '',
      address: staff.address ?? '',
    };
    this.drawerMode.set('edit');
  }

  openResetPassword(staff: ManagementAccount): void {
    this.errorMessage.set('');
    this.successMessage.set('');
    this.passwordForm = {
      userId: staff.userId,
      username: staff.username ?? '',
      fullName: staff.displayName,
      newPassword: '',
      confirmPassword: '',
    };
    this.drawerMode.set('password');
  }

  closeDrawer(): void {
    this.drawerMode.set(null);
  }

  async submitCreate(): Promise<void> {
    if (!await this.confirmations.confirm({
      title: 'Tạo tài khoản nhân viên?',
      message: `Tài khoản nhân viên “${this.createForm.username.trim()}” sẽ được tạo với quyền STAFF.`,
      confirmLabel: 'Tạo nhân viên',
      tone: 'primary',
    })) return;

    this.isSaving.set(true);
    this.errorMessage.set('');
    this.management.createStaff({
      username: this.createForm.username.trim(),
      password: this.createForm.password,
      fullName: this.createForm.fullName.trim(),
      phone: this.createForm.phone.trim() || null,
      email: this.createForm.email.trim() || null,
    }).pipe(
      finalize(() => this.isSaving.set(false)),
    ).subscribe({
      next: () => {
        this.successMessage.set('Đã tạo tài khoản nhân viên mới.');
        this.closeDrawer();
        this.loadStaff();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async submitEdit(): Promise<void> {
    if (!await this.confirmations.confirm({
      title: 'Cập nhật thông tin nhân viên?',
      message: `Thông tin hồ sơ của nhân viên “${this.editForm.username}” sẽ được lưu lại.`,
      confirmLabel: 'Lưu thay đổi',
      tone: 'primary',
    })) return;

    this.isSaving.set(true);
    this.errorMessage.set('');
    this.management.updateStaff(this.editForm.userId, {
      fullName: this.editForm.fullName.trim(),
      phone: this.editForm.phone.trim() || null,
      email: this.editForm.email.trim() || null,
      address: this.editForm.address.trim() || null,
    }).pipe(
      finalize(() => this.isSaving.set(false)),
    ).subscribe({
      next: () => {
        this.successMessage.set('Đã cập nhật thông tin nhân viên.');
        this.closeDrawer();
        this.loadStaff();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async submitResetPassword(): Promise<void> {
    if (this.passwordForm.newPassword !== this.passwordForm.confirmPassword) {
      this.errorMessage.set('Mật khẩu xác nhận chưa khớp.');
      return;
    }
    if (!await this.confirmations.confirm({
      title: 'Cấp lại mật khẩu nhân viên?',
      message: `Mật khẩu của “${this.passwordForm.username}” sẽ được đặt lại và các phiên đăng nhập cũ sẽ bị thu hồi.`,
      confirmLabel: 'Đặt lại mật khẩu',
      tone: 'primary',
    })) return;

    this.isSaving.set(true);
    this.errorMessage.set('');
    this.management.resetStaffPassword(this.passwordForm.userId, this.passwordForm.newPassword).pipe(
      finalize(() => this.isSaving.set(false)),
    ).subscribe({
      next: () => {
        this.successMessage.set('Đã cấp lại mật khẩu nhân viên.');
        this.closeDrawer();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async toggleBan(staff: ManagementAccount): Promise<void> {
    const banning = staff.isActive;
    if (!await this.confirmations.confirm({
      title: banning ? 'Khóa tài khoản nhân viên?' : 'Mở khóa tài khoản nhân viên?',
      message: banning
        ? `Nhân viên “${staff.displayName || staff.username}” sẽ bị khóa và đăng xuất ngay lập tức.`
        : `Nhân viên “${staff.displayName || staff.username}” sẽ được phép đăng nhập trở lại.`,
      confirmLabel: banning ? 'Khóa tài khoản' : 'Mở khóa',
      tone: banning ? 'danger' : 'primary',
    })) return;

    this.isSaving.set(true);
    this.errorMessage.set('');
    const request = banning
      ? this.management.banStaff(staff.userId)
      : this.management.unbanStaff(staff.userId);
    request.pipe(finalize(() => this.isSaving.set(false))).subscribe({
      next: () => {
        this.successMessage.set(banning ? 'Đã khóa tài khoản nhân viên.' : 'Đã mở khóa tài khoản nhân viên.');
        this.loadStaff();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async deleteStaff(staff: ManagementAccount): Promise<void> {
    if (!await this.confirmations.confirm({
      title: 'Xóa tài khoản nhân viên?',
      message: `Tài khoản “${staff.displayName || staff.username}” sẽ bị vô hiệu hóa vĩnh viễn và không thể đăng nhập lại.`,
      confirmLabel: 'Xóa nhân viên',
      tone: 'danger',
    })) return;

    this.isSaving.set(true);
    this.errorMessage.set('');
    this.management.deleteStaff(staff.userId).pipe(
      finalize(() => this.isSaving.set(false)),
    ).subscribe({
      next: () => {
        this.successMessage.set('Đã xóa tài khoản nhân viên.');
        this.loadStaff();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }
}
