import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Product, ProductDiscount, Voucher } from '../../../../core/models/api.model';
import { ManagementApiService } from '../../../../core/services/management-api.service';
import { apiErrorMessage } from '../../../../core/errors/api-error-message';
import { finalize } from 'rxjs';

@Component({
  selector: 'app-management-promotions-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './management-promotions-page.html',
  styleUrl: './management-promotions-page.scss',
})
export class ManagementPromotionsPageComponent implements OnInit {
  private readonly management = inject(ManagementApiService);

  readonly discounts = signal<ProductDiscount[]>([]);
  readonly vouchers = signal<Voucher[]>([]);
  readonly supplierProducts = signal<Product[]>([]);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  discountForm = {
    code: '', name: '', discountPercent: 10, applyToAll: true, supplierProductId: '',
    startAt: '', endAt: '',
  };
  voucherForm = {
    code: '', name: '', discountAmount: 20000, minOrderAmount: 100000,
    usageLimit: 100, perUserLimit: 5, startAt: '', endAt: '',
  };

  ngOnInit(): void {
    const now = new Date();
    const later = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    this.discountForm.startAt = this.toLocalDateTime(now);
    this.discountForm.endAt = this.toLocalDateTime(later);
    this.voucherForm.startAt = this.discountForm.startAt;
    this.voucherForm.endAt = this.discountForm.endAt;
    this.loadPromotions();
  }

  loadPromotions(): void {
    this.management.productDiscounts().subscribe({
      next: (result) => this.discounts.set(result.items),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
    this.management.vouchers().subscribe({
      next: (result) => this.vouchers.set(result.items),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
    this.isLoading.set(true);
    this.management.supplierProducts().pipe(
      finalize(() => this.isLoading.set(false)),
    ).subscribe({
      next: (result) => this.supplierProducts.set(result.items),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  createDiscount(): void {
    this.management.createProductDiscount({
      code: this.discountForm.code,
      name: this.discountForm.name,
      discountPercent: this.discountForm.discountPercent,
      applyToAll: this.discountForm.applyToAll,
      supplierProductIds: this.discountForm.applyToAll ? undefined : [this.discountForm.supplierProductId],
      startAt: new Date(this.discountForm.startAt).toISOString(),
      endAt: new Date(this.discountForm.endAt).toISOString(),
    }).subscribe({
      next: () => {
        this.successMessage.set('Chương trình giảm giá đã được tạo.');
        this.loadPromotions();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  createVoucher(): void {
    this.management.createVoucher({
      ...this.voucherForm,
      startAt: new Date(this.voucherForm.startAt).toISOString(),
      endAt: new Date(this.voucherForm.endAt).toISOString(),
    }).subscribe({
      next: () => {
        this.successMessage.set('Mã ưu đãi đã được tạo.');
        this.loadPromotions();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  private toLocalDateTime(date: Date): string {
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
    return localDate.toISOString().slice(0, 16);
  }
}
