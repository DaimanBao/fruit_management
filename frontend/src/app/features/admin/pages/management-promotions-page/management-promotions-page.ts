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

  readonly activeForm = signal<'discount' | 'voucher' | null>(null);
  readonly editingDiscountId = signal<string | null>(null);
  readonly editingVoucherId = signal<string | null>(null);

  readonly searchTerm = signal('');
  readonly statusFilter = signal<StatusFilter>('ALL');

  readonly filteredDiscounts = computed(() => {
    const search = this.searchTerm().trim().toLowerCase();
    const status = this.statusFilter();
    return this.discounts().filter((discount) => {
      const matchesSearch = !search ||
        discount.code.toLowerCase().includes(search) ||
        discount.name.toLowerCase().includes(search);
      const matchesStatus = status === 'ALL' || this.getStatus(discount) === status;
      return matchesSearch && matchesStatus;
    });
  });

  readonly filteredVouchers = computed(() => {
    const search = this.searchTerm().trim().toLowerCase();
    const status = this.statusFilter();
    return this.vouchers().filter((voucher) => {
      const matchesSearch = !search ||
        voucher.code.toLowerCase().includes(search) ||
        voucher.name.toLowerCase().includes(search);
      const matchesStatus = status === 'ALL' || this.getStatus(voucher) === status;
      return matchesSearch && matchesStatus;
    });
  });

  readonly activeDiscountsCount = computed(() =>
    this.discounts().filter((discount) => this.getStatus(discount) === 'ACTIVE').length,
  );

  readonly activeVouchersCount = computed(() =>
    this.vouchers().filter((voucher) =>
      this.getStatus(voucher) === 'ACTIVE' && this.remainingUses(voucher) > 0).length,
  );

  readonly expiringSoonVouchersCount = computed(() => {
    const now = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    return this.vouchers().filter((voucher) => {
      if (this.getStatus(voucher) !== 'ACTIVE') return false;
      const remaining = this.remainingUses(voucher);
      const lowUses = remaining <= Math.max(5, Math.ceil(voucher.usageLimit * 0.2));
      const endMs = new Date(voucher.endAt).getTime();
      const expiringSoon = endMs > now && (endMs - now) <= sevenDaysMs;
      return lowUses || expiringSoon;
    }).length;
  });

  discountForm = {
    code: '', name: '', discountPercent: 10, applyToAll: true, supplierProductId: '',
    startAt: '', endAt: '',
  };
  voucherForm = {
    code: '', name: '', discountAmount: 20000, minOrderAmount: 100000,
    usageLimit: 100, perUserLimit: 5, startAt: '', endAt: '',
  };

  ngOnInit(): void {
    this.resetDiscountForm();
    this.resetVoucherForm();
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

  getStatus(item: { isActive?: boolean; deletedAt?: string | null; endAt: string }): PromotionStatus {
    if (item.deletedAt || item.isActive === false) return 'INACTIVE';
    if (new Date(item.endAt).getTime() <= Date.now()) return 'EXPIRED';
    return 'ACTIVE';
  }

  statusLabel(status: PromotionStatus): string {
    switch (status) {
      case 'ACTIVE': return 'Đang bật';
      case 'INACTIVE': return 'Đã tắt';
      case 'EXPIRED': return 'Hết hạn';
    }
  }

  remainingUses(voucher: Voucher): number {
    if (typeof voucher.remainingUses === 'number' && !Number.isNaN(voucher.remainingUses)) {
      return voucher.remainingUses;
    }
    return Math.max(0, voucher.usageLimit - (voucher.usedCount ?? 0));
  }

  openCreateDiscount(): void {
    this.editingDiscountId.set(null);
    this.resetDiscountForm();
    this.activeForm.set('discount');
  }

  openEditDiscount(discount: ProductDiscount): void {
    this.editingDiscountId.set(discount.id);
    this.discountForm = {
      code: discount.code,
      name: discount.name,
      discountPercent: discount.discountPercent,
      applyToAll: discount.applyToAll,
      supplierProductId: discount.supplierProductIds[0] ?? '',
      startAt: this.toLocalDateTime(new Date(discount.startAt)),
      endAt: this.toLocalDateTime(new Date(discount.endAt)),
    };
    this.activeForm.set('discount');
  }

  openCreateVoucher(): void {
    this.editingVoucherId.set(null);
    this.resetVoucherForm();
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
    const isEdit = Boolean(editId);
    if (!await this.confirmations.confirm({
      title: isEdit ? 'Cập nhật chương trình giảm giá?' : 'Tạo chương trình giảm giá?',
      message: `Mức giảm ${this.discountForm.discountPercent}% sẽ áp dụng ${this.discountForm.applyToAll ? 'cho toàn bộ mặt hàng' : 'cho mặt hàng đã chọn'}.`,
      confirmLabel: isEdit ? 'Lưu thay đổi' : 'Tạo chương trình',
      tone: 'primary',
    })) return;

    this.isSaving.set(true);
    this.errorMessage.set('');
    const request$ = editId
      ? this.management.updateProductDiscount(editId, {
          name: this.discountForm.name,
          discountPercent: this.discountForm.discountPercent,
          applyToAll: this.discountForm.applyToAll,
          supplierProductIds: this.discountForm.applyToAll ? undefined : [this.discountForm.supplierProductId],
          startAt: new Date(this.discountForm.startAt).toISOString(),
          endAt: new Date(this.discountForm.endAt).toISOString(),
        })
      : this.management.createProductDiscount({
          code: this.discountForm.code,
          name: this.discountForm.name,
          discountPercent: this.discountForm.discountPercent,
          applyToAll: this.discountForm.applyToAll,
          supplierProductIds: this.discountForm.applyToAll ? undefined : [this.discountForm.supplierProductId],
          startAt: new Date(this.discountForm.startAt).toISOString(),
          endAt: new Date(this.discountForm.endAt).toISOString(),
        });

    request$.pipe(finalize(() => this.isSaving.set(false))).subscribe({
      next: () => {
        this.successMessage.set(isEdit ? 'Chương trình giảm giá đã được cập nhật.' : 'Chương trình giảm giá đã được tạo.');
        this.closeForm();
        this.loadPromotions();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async toggleDiscountActive(discount: ProductDiscount): Promise<void> {
    const nextActive = !discount.isActive;
    if (!await this.confirmations.confirm({
      title: nextActive ? 'Bật chương trình giảm giá?' : 'Tắt chương trình giảm giá?',
      message: `${nextActive ? 'Kích hoạt' : 'Tạm tắt'} chương trình "${discount.name}" (${discount.code}).`,
      confirmLabel: nextActive ? 'Bật ngay' : 'Tắt ngay',
      tone: 'primary',
    })) return;

    this.errorMessage.set('');
    this.management.updateProductDiscount(discount.id, { isActive: nextActive }).subscribe({
      next: () => {
        this.successMessage.set(nextActive ? 'Đã bật chương trình giảm giá.' : 'Đã tắt chương trình giảm giá.');
        this.loadPromotions();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async deleteDiscount(discount: ProductDiscount): Promise<void> {
    if (!await this.confirmations.confirm({
      title: 'Xóa chương trình giảm giá?',
      message: `Chương trình "${discount.name}" (${discount.code}) sẽ bị vô hiệu hóa và ẩn khỏi danh sách.`,
      confirmLabel: 'Xóa chương trình',
      tone: 'danger',
    })) return;

    this.errorMessage.set('');
    this.management.deleteProductDiscount(discount.id).subscribe({
      next: () => {
        this.successMessage.set('Đã xóa chương trình giảm giá.');
        this.loadPromotions();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async saveVoucher(): Promise<void> {
    const editId = this.editingVoucherId();
    const isEdit = Boolean(editId);
    if (!await this.confirmations.confirm({
      title: isEdit ? 'Cập nhật mã voucher?' : 'Tạo mã voucher?',
      message: `Mã ${this.voucherForm.code || 'mới'} có mức giảm ${this.voucherForm.discountAmount.toLocaleString('vi-VN')} đ.`,
      confirmLabel: isEdit ? 'Lưu thay đổi' : 'Tạo voucher',
      tone: 'primary',
    })) return;

    this.isSaving.set(true);
    this.errorMessage.set('');
    const request$ = editId
      ? this.management.updateVoucher(editId, {
          name: this.voucherForm.name,
          discountAmount: this.voucherForm.discountAmount,
          minOrderAmount: this.voucherForm.minOrderAmount,
          usageLimit: this.voucherForm.usageLimit,
          perUserLimit: this.voucherForm.perUserLimit,
          startAt: new Date(this.voucherForm.startAt).toISOString(),
          endAt: new Date(this.voucherForm.endAt).toISOString(),
        })
      : this.management.createVoucher({
          ...this.voucherForm,
          startAt: new Date(this.voucherForm.startAt).toISOString(),
          endAt: new Date(this.voucherForm.endAt).toISOString(),
        });

    request$.pipe(finalize(() => this.isSaving.set(false))).subscribe({
      next: () => {
        this.successMessage.set(isEdit ? 'Mã ưu đãi đã được cập nhật.' : 'Mã ưu đãi đã được tạo.');
        this.closeForm();
        this.loadPromotions();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async toggleVoucherActive(voucher: Voucher): Promise<void> {
    const nextActive = !(voucher.isActive ?? true);
    if (!await this.confirmations.confirm({
      title: nextActive ? 'Bật mã voucher?' : 'Tắt mã voucher?',
      message: `${nextActive ? 'Kích hoạt' : 'Tạm tắt'} mã voucher "${voucher.code}".`,
      confirmLabel: nextActive ? 'Bật ngay' : 'Tắt ngay',
      tone: 'primary',
    })) return;

    this.errorMessage.set('');
    this.management.updateVoucher(voucher.id, { isActive: nextActive }).subscribe({
      next: () => {
        this.successMessage.set(nextActive ? 'Đã bật mã voucher.' : 'Đã tắt mã voucher.');
        this.loadPromotions();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async deleteVoucher(voucher: Voucher): Promise<void> {
    if (!await this.confirmations.confirm({
      title: 'Xóa mã voucher?',
      message: `Mã voucher "${voucher.code}" sẽ bị vô hiệu hóa và không thể sử dụng nữa.`,
      confirmLabel: 'Xóa voucher',
      tone: 'danger',
    })) return;

    this.errorMessage.set('');
    this.management.deleteVoucher(voucher.id).subscribe({
      next: () => {
        this.successMessage.set('Đã xóa mã voucher.');
        this.loadPromotions();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  private resetDiscountForm(): void {
    const now = new Date();
    const later = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    this.discountForm = {
      code: '',
      name: '',
      discountPercent: 10,
      applyToAll: true,
      supplierProductId: '',
      startAt: this.toLocalDateTime(now),
      endAt: this.toLocalDateTime(later),
    };
  }

  private resetVoucherForm(): void {
    const now = new Date();
    const later = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    this.voucherForm = {
      code: '',
      name: '',
      discountAmount: 20000,
      minOrderAmount: 100000,
      usageLimit: 100,
      perUserLimit: 5,
      startAt: this.toLocalDateTime(now),
      endAt: this.toLocalDateTime(later),
    };
  }

  private toLocalDateTime(date: Date): string {
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
    return localDate.toISOString().slice(0, 16);
  }
}
