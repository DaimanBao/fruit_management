import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { apiErrorMessage } from '../../../../core/errors/api-error-message';
import { ManagementAccount } from '../../../../core/models/management.model';
import { ConfirmService } from '../../../../core/services/confirm.service';
import { ManagementApiService } from '../../../../core/services/management-api.service';

@Component({
  selector: 'app-management-customers-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './management-customers-page.html',
  styleUrl: './management-customers-page.scss',
})
export class ManagementCustomersPageComponent implements OnInit {
  private readonly management = inject(ManagementApiService);
  private readonly confirmations = inject(ConfirmService);

  readonly customers = signal<ManagementAccount[]>([]);
  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  search = '';

  ngOnInit(): void {
    this.loadCustomers();
  }

  loadCustomers(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.management.customerList(this.search.trim()).pipe(
      finalize(() => this.isLoading.set(false)),
    ).subscribe({
      next: (result) => this.customers.set(result.items),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async toggleBan(customer: ManagementAccount): Promise<void> {
    const banning = customer.isActive;
    if (!await this.confirmations.confirm({
      title: banning ? 'Khóa tài khoản khách hàng?' : 'Mở khóa tài khoản khách hàng?',
      message: banning
        ? `Khách hàng “${customer.displayName || customer.username}” sẽ bị khóa và đăng xuất khỏi cửa hàng ngay lập tức.`
        : `Khách hàng “${customer.displayName || customer.username}” sẽ được mở khóa và có thể đăng nhập lại.`,
      confirmLabel: banning ? 'Khóa tài khoản' : 'Mở khóa',
      tone: banning ? 'danger' : 'primary',
    })) return;

    this.isSaving.set(true);
    this.errorMessage.set('');
    const request = banning
      ? this.management.banCustomer(customer.userId)
      : this.management.unbanCustomer(customer.userId);
    request.pipe(finalize(() => this.isSaving.set(false))).subscribe({
      next: () => {
        this.successMessage.set(banning ? 'Đã khóa tài khoản khách hàng.' : 'Đã mở khóa tài khoản khách hàng.');
        this.loadCustomers();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }
}
