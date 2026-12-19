import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Product, ProductDiscount, Voucher } from '../../../../core/models/api.model';
import { ManagementApiService } from '../../../../core/services/management-api.service';
import { apiErrorMessage } from '../../../../core/errors/api-error-message';
import { ConfirmService } from '../../../../core/services/confirm.service';
import { ManagementDrawerComponent } from '../../../../core/components/management-drawer/management-drawer';
import { finalize } from 'rxjs';

type PromotionStatus = 'ACTIVE' | 'INACTIVE' | 'EXPIRED';
type StatusFilter = 'ALL' | PromotionStatus;

@Component({
  selector: 'app-management-promotions-page',
  standalone: true,
  imports: [CommonModule, FormsModule, ManagementDrawerComponent],
  templateUrl: './management-promotions-page.html',
  styleUrl: './management-promotions-page.scss',
})
export class ManagementPromotionsPageComponent implements OnInit {
  private readonly management = inject(ManagementApiService);
  private readonly confirmations = inject(ConfirmService);

  readonly discounts = signal<ProductDiscount[]>([]);
  readonly vouchers = signal<Voucher[]>([]);
  readonly supplierProducts = signal<Product[]>([]);
  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');

  readonly searchTerm = signal('');
  readonly statusFilter = signal<StatusFilter>('ALL');

  readonly activeForm = signal<'discount' | 'voucher' | null>(null);
  readonly editingDiscountId = signal<string | null>(null);
  readonly editingVoucherId = signal<string | null>(null);

  discountForm = {
    code: '', name: '', discountPercent: 10, applyToAll: true, supplierProductId: '',
    startAt: '', endAt: '',
  };
  voucherForm = {
    code: '', name: '', discountAmount: 20000, minOrderAmount: 100000,
    usageLimit: 100, perUserLimit: 5, startAt: '', endAt: '',
  };

  readonly activeDiscountsCount = computed(() =>
    this.discounts().filter((d) => this.getStatus(d.isActive, d.endAt) === 'ACTIVE').length,
  );

  readonly activeVouchersCount = computed(() =>
    this.vouchers().filter((v) =>
      this.getStatus(v.isActive ?? true, v.endAt) === 'ACTIVE' && this.remainingUses(v) > 0,
    ).length,
  );

  readonly expiringOrLowVouchersCount = computed(() => {
    const now = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    return this.vouchers().filter((v) => {
      if (this.getStatus(v.isActive ?? true, v.endAt) !== 'ACTIVE') return false;
      const rem = this.remainingUses(v);
      const endsInMs = new Date(v.endAt).getTime() - now;
      return rem <= 10 || (endsInMs > 0 && endsInMs <= sevenDaysMs);
    }).length;
  });

  readonly filteredDiscounts = computed(() => {
    const q = this.searchTerm().trim().toLowerCase();
    const filter = this.statusFilter();
    return this.discounts().filter((d) => {
      const status = this.getStatus(d.isActive, d.endAt);
      if (filter !== 'ALL' && status !== filter) return false;
      if (!q) return true;
      return d.code.toLowerCase().includes(q) || d.name.toLowerCase().includes(q);
    });
  });

  readonly filteredVouchers = computed(() => {
    const q = this.searchTerm().trim().toLowerCase();
    const filter = this.statusFilter();
    return this.vouchers().filter((v) => {
      const status = this.getStatus(v.isActive ?? true, v.endAt);
      if (filter !== 'ALL' && status !== filter) return false;
      if (!q) return true;
      return v.code.toLowerCase().includes(q) || v.name.toLowerCase().includes(q);
    });
  });

  ngOnInit(): void {
    this.resetForms();
    this.loadPromotions();
  }

  loadPromotions(): void {
    this.errorMessage.set('');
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

  openCreateDiscount(): void {
    this.editingDiscountId.set(null);
    this.resetForms();
    this.activeForm.set('discount');
  }

  openEditDiscount(discount: ProductDiscount): void {
    this.editingDiscountId.set(discount.id);
    this.discountForm = {
      code: discount.code,
      name: discount.name,
      discountPercent: discount.discountPercent,
      applyToAll: discount.applyToAll,
      supplierProductId: discount.supplierProductIds?.[0] ?? '',
      startAt: this.toLocalDateTime(new Date(discount.startAt)),
      endAt: this.toLocalDateTime(new Date(discount.endAt)),
    };
    this.activeForm.set('discount');
  }

  openCreateVoucher(): void {
    this.editingVoucherId.set(null);
    this.resetForms();
    this.activeForm.set('voucher');
  }

  openEditVoucher(voucher: Voucher): void {
    this.editingVoucherId.set(voucher.id);
    this.voucherForm = {
      code: voucher.code,
      name: voucher.name,
      discountAmount: voucher.discountAmount,
      minOrderAmount: voucher.minOrderAmount,
      usageLimit: voucher.usageLimit,
      perUserLimit: voucher.perUserLimit,
      startAt: this.toLocalDateTime(new Date(voucher.startAt)),
      endAt: this.toLocalDateTime(new Date(voucher.endAt)),
    };
    this.activeForm.set('voucher');
  }

  closeForm(): void {
    this.activeForm.set(null);
    this.editingDiscountId.set(null);
    this.editingVoucherId.set(null);
  }

  async saveDiscount(): Promise<void> {
    const editId = this.editingDiscountId();
    if (!await this.confirmations.confirm({
      title: editId ? 'Cập nhật chương trình giảm giá?' : 'Tạo chương trình giảm giá?',
      message: `Mức giảm ${this.discountForm.discountPercent}% sẽ áp dụng ${this.discountForm.applyToAll ? 'cho toàn bộ mặt hàng' : 'cho mặt hàng đã chọn'}.`,
      confirmLabel: editId ? 'Lưu thay đổi' : 'Tạo chương trình',
      tone: 'primary',
    })) return;

    this.isSaving.set(true);
    const payload = {
      code: this.discountForm.code,
      name: this.discountForm.name,
      discountPercent: this.discountForm.discountPercent,
      applyToAll: this.discountForm.applyToAll,
      supplierProductIds: this.discountForm.applyToAll ? undefined : [this.discountForm.supplierProductId],
      startAt: new Date(this.discountForm.startAt).toISOString(),
      endAt: new Date(this.discountForm.endAt).toISOString(),
    };
    const request$ = editId
      ? this.management.updateProductDiscount(editId, payload)
      : this.management.createProductDiscount(payload);

    request$.pipe(finalize(() => this.isSaving.set(false))).subscribe({
      next: () => {
        this.successMessage.set(editId ? 'Đã cập nhật chương trình giảm giá.' : 'Chương trình giảm giá đã được tạo.');
        this.closeForm();
        this.loadPromotions();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async toggleDiscountStatus(discount: ProductDiscount): Promise<void> {
    const nextActive = !discount.isActive;
    if (!await this.confirmations.confirm({
      title: nextActive ? 'Bật chương trình giảm giá?' : 'Tắt chương trình giảm giá?',
      message: `Chương trình "${discount.name}" (${discount.code}) sẽ được ${nextActive ? 'kích hoạt lại' : 'tạm tắt'}.`,
      confirmLabel: nextActive ? 'Bật ngay' : 'Tắt ngay',
      tone: nextActive ? 'primary' : 'danger',
    })) return;

    this.management.updateProductDiscount(discount.id, { isActive: nextActive }).subscribe({
      next: () => {
        this.successMessage.set(`Đã ${nextActive ? 'bật' : 'tắt'} chương trình ${discount.code}.`);
        this.loadPromotions();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async restoreDiscount(discount: ProductDiscount): Promise<void> {
    if (!await this.confirmations.confirm({
      title: 'Khôi phục chương trình giảm giá?',
      message: `Khôi phục chương trình "${discount.name}" (${discount.code}) đã xóa?`,
      confirmLabel: 'Khôi phục',
      tone: 'primary',
    })) return;

    this.management.restoreProductDiscount(discount.id).subscribe({
      next: () => {
        this.successMessage.set(`Đã khôi phục chương trình ${discount.code}.`);
        this.loadPromotions();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async deleteDiscount(discount: ProductDiscount): Promise<void> {
    if (!await this.confirmations.confirm({
      title: 'Vô hiệu hóa chương trình giảm giá?',
      message: `Bạn có chắc muốn vô hiệu hóa "${discount.name}" (${discount.code})?`,
      confirmLabel: 'Vô hiệu hóa',
      tone: 'danger',
    })) return;

    this.management.deleteProductDiscount(discount.id).subscribe({
      next: () => {
        this.successMessage.set(`Đã vô hiệu hóa chương trình ${discount.code}.`);
        this.loadPromotions();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async saveVoucher(): Promise<void> {
    const editId = this.editingVoucherId();
    if (!await this.confirmations.confirm({
      title: editId ? 'Cập nhật mã voucher?' : 'Tạo mã voucher?',
      message: `Mã ${this.voucherForm.code || 'mới'} sẽ giảm ${this.voucherForm.discountAmount.toLocaleString('vi-VN')} đ.`,
      confirmLabel: editId ? 'Lưu thay đổi' : 'Tạo voucher',
      tone: 'primary',
    })) return;

    this.isSaving.set(true);
    const payload = {
      ...this.voucherForm,
      startAt: new Date(this.voucherForm.startAt).toISOString(),
      endAt: new Date(this.voucherForm.endAt).toISOString(),
    };
    const request$ = editId
      ? this.management.updateVoucher(editId, payload)
      : this.management.createVoucher(payload);

    request$.pipe(finalize(() => this.isSaving.set(false))).subscribe({
      next: () => {
        this.successMessage.set(editId ? 'Đã cập nhật mã voucher.' : 'Mã ưu đãi đã được tạo.');
        this.closeForm();
        this.loadPromotions();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async toggleVoucherStatus(voucher: Voucher): Promise<void> {
    const nextActive = !(voucher.isActive ?? true);
    if (!await this.confirmations.confirm({
      title: nextActive ? 'Bật mã voucher?' : 'Tắt mã voucher?',
      message: `Mã "${voucher.code}" sẽ được ${nextActive ? 'kích hoạt lại' : 'tạm tắt'}.`,
      confirmLabel: nextActive ? 'Bật ngay' : 'Tắt ngay',
      tone: nextActive ? 'primary' : 'danger',
    })) return;

    this.management.updateVoucher(voucher.id, { isActive: nextActive }).subscribe({
      next: () => {
        this.successMessage.set(`Đã ${nextActive ? 'bật' : 'tắt'} mã ${voucher.code}.`);
        this.loadPromotions();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async restoreVoucher(voucher: Voucher): Promise<void> {
    if (!await this.confirmations.confirm({
      title: 'Khôi phục mã voucher?',
      message: `Khôi phục mã "${voucher.code}" đã xóa?`,
      confirmLabel: 'Khôi phục',
      tone: 'primary',
    })) return;

    this.management.restoreVoucher(voucher.id).subscribe({
      next: () => {
        this.successMessage.set(`Đã khôi phục mã ${voucher.code}.`);
        this.loadPromotions();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async deleteVoucher(voucher: Voucher): Promise<void> {
    if (!await this.confirmations.confirm({
      title: 'Vô hiệu hóa mã voucher?',
      message: `Bạn có chắc muốn vô hiệu hóa mã "${voucher.code}"?`,
      confirmLabel: 'Vô hiệu hóa',
      tone: 'danger',
    })) return;

    this.management.deleteVoucher(voucher.id).subscribe({
      next: () => {
        this.successMessage.set(`Đã vô hiệu hóa mã ${voucher.code}.`);
        this.loadPromotions();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  remainingUses(voucher: Voucher): number {
    return voucher.remainingUses ?? Math.max(0, voucher.usageLimit - (voucher.usedCount ?? 0));
  }

  getStatus(isActive: boolean, endAt: string): PromotionStatus {
    if (!isActive) return 'INACTIVE';
    if (new Date(endAt).getTime() < Date.now()) return 'EXPIRED';
    return 'ACTIVE';
  }

  statusLabel(status: PromotionStatus): string {
    if (status === 'ACTIVE') return 'Đang bật';
    if (status === 'EXPIRED') return 'Hết hạn';
    return 'Đã tắt';
  }

  private resetForms(): void {
    const now = new Date();
    const later = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const startAt = this.toLocalDateTime(now);
    const endAt = this.toLocalDateTime(later);
    this.discountForm = {
      code: '', name: '', discountPercent: 10, applyToAll: true, supplierProductId: '',
      startAt, endAt,
    };
    this.voucherForm = {
      code: '', name: '', discountAmount: 20000, minOrderAmount: 100000,
      usageLimit: 100, perUserLimit: 5, startAt, endAt,
    };
  }

  private toLocalDateTime(date: Date): string {
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
    return localDate.toISOString().slice(0, 16);
  }
}
