import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InventoryProduct } from '../../../../core/models/management.model';
import { ManagementApiService } from '../../../../core/services/management-api.service';
import { apiErrorMessage } from '../../../../core/errors/api-error-message';
import { ConfirmService } from '../../../../core/services/confirm.service';
import { finalize } from 'rxjs';

@Component({
  selector: 'app-inventory-batch-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './inventory-batch-page.html',
  styleUrl: './inventory-batch-page.scss',
})
export class InventoryBatchPageComponent implements OnInit {
  private readonly management = inject(ManagementApiService);
  private readonly confirmations = inject(ConfirmService);

  readonly products = signal<Array<InventoryProduct & { adjustment: number }>>([]);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');

  ngOnInit(): void {
    this.loadInventory();
  }

  private formatQuantity(value: number): string {
    return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value);
  }

  loadInventory(): void {
    this.isLoading.set(true);
    this.management.supplierProducts().pipe(
      finalize(() => this.isLoading.set(false)),
    ).subscribe({
      next: (result) => {
        this.products.set(result.items.map((item) => ({
          id: item.id,
          sku: item.sku,
          price: item.price,
          costPrice: 0,
          isActive: item.isActive,
          product: item.product,
          supplier: item.supplier,
          origin: item.origin,
          inventory: item.inventory,
          adjustment: 0,
        })));
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  async adjustStock(product: InventoryProduct & { adjustment: number }): Promise<void> {
    const stock = product.inventory?.stock ?? 0;
    const nextStock = stock + Number(product.adjustment);
    if (!Number.isFinite(nextStock) || nextStock < 0 || !product.adjustment) {
      this.errorMessage.set('Nhập mức điều chỉnh khác 0 và không làm tồn kho âm.');
      return;
    }
    if (!await this.confirmations.confirm({
      title: 'Cập nhật tồn kho?',
      message: `Tồn kho ${product.sku} sẽ thay đổi từ ${this.formatQuantity(stock)} thành ${this.formatQuantity(nextStock)}.`,
      confirmLabel: 'Cập nhật tồn kho',
      tone: 'primary',
    })) return;

    this.management.updateInventory(product.id, {
      stock: nextStock,
      minStock: product.inventory?.minStock ?? 0,
      maxStock: product.inventory?.maxStock ?? 1000,
    }).subscribe({
      next: () => {
        this.successMessage.set(`Tồn kho ${product.sku} đã được cập nhật.`);
        product.adjustment = 0;
        this.loadInventory();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }
}
