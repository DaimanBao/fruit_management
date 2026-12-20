import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CartService } from '../../../../core/services/cart.service';
import { ClientAuthStore } from '../../../../core/stores/client-auth.store';
import { apiErrorMessage } from '../../../../core/errors/api-error-message';
import { ConfirmService } from '../../../../core/services/confirm.service';
import { finalize } from 'rxjs';

@Component({
  selector: 'app-cart-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './cart-page.html',
  styleUrl: './cart-page.scss',
})
export class CartPageComponent implements OnInit {
  readonly cart = inject(CartService);
  private readonly auth = inject(ClientAuthStore);
  private readonly router = inject(Router);
  private readonly confirmations = inject(ConfirmService);
  readonly selectedItemIds = signal<ReadonlySet<string>>(new Set());
  readonly selectedTotal = computed(() => this.cart.items()
    .filter((item) => this.selectedItemIds().has(item.id))
    .reduce((total, item) => total + (item.product?.price ?? 0) * item.quantity, 0));
  readonly allItemsSelected = computed(() =>
    this.cart.items().length > 0 && this.cart.items().every((item) => this.selectedItemIds().has(item.id)),
  );
  readonly errorMessage = signal('');
  readonly isLoading = signal(true);

  ngOnInit(): void {
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/auth']);
      return;
    }
    this.cart.load().pipe(
      finalize(() => this.isLoading.set(false)),
    ).subscribe({
      next: (cart) => {
        this.selectedItemIds.set(new Set(cart.items.map((item) => item.id)));
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  toggleItem(itemId: string): void {
    this.selectedItemIds.update((ids) => {
      const next = new Set(ids);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  }

  isSelected(itemId: string): boolean {
    return this.selectedItemIds().has(itemId);
  }

  toggleAllItems(): void {
    if (this.allItemsSelected()) {
      this.selectedItemIds.set(new Set());
      return;
    }
    this.selectedItemIds.set(new Set(this.cart.items().map((item) => item.id)));
  }

  updateQuantity(itemId: string, quantity: number, input?: HTMLInputElement): void {
    const item = this.cart.items().find((cartItem) => cartItem.id === itemId);
    if (!item) return;

    const allowDecimal = item.product?.allowDecimal ?? false;
    const previousQuantity = item.quantity;
    if (!Number.isFinite(quantity) || quantity <= 0) {
      if (input) input.value = String(previousQuantity);
      return;
    }

    const normalized = allowDecimal
      ? Number(Math.max(0.1, quantity).toFixed(2))
      : Math.max(1, Math.round(quantity));

    if (input) input.value = String(normalized);
    if (normalized === previousQuantity) return;

    this.errorMessage.set('');
    this.cart.update(itemId, normalized).subscribe({
      error: (error: unknown) => {
        if (input) input.value = String(previousQuantity);
        this.errorMessage.set(apiErrorMessage(error));
      },
    });
  }

  onQuantityChange(event: Event, itemId: string): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    this.updateQuantity(itemId, Number(input.value), input);
  }

  async remove(itemId: string): Promise<void> {
    const item = this.cart.items().find((cartItem) => cartItem.id === itemId);
    const confirmed = await this.confirmations.confirm({
      title: 'Xóa khỏi giỏ hàng?',
      message: `Mặt hàng “${item?.product?.productName ?? 'này'}” sẽ được gỡ khỏi giỏ của bạn.`,
      confirmLabel: 'Xóa mặt hàng',
      tone: 'danger',
    });
    if (!confirmed) return;

    this.cart.remove(itemId).subscribe({
      next: () => this.selectedItemIds.update((ids) => {
        const next = new Set(ids);
        next.delete(itemId);
        return next;
      }),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  proceedToCheckout(): void {
    const selected = this.cart.items().filter((item) => this.selectedItemIds().has(item.id));
    if (!selected.length) {
      this.errorMessage.set('Chọn ít nhất một mặt hàng để tiếp tục.');
      return;
    }
    if (selected.some((item) => !item.isAvailable)) {
      this.errorMessage.set('Bỏ chọn hoặc xóa các mặt hàng hiện không thể bán.');
      return;
    }
    void this.router.navigate(['/checkout'], {
      queryParams: { items: selected.map((item) => item.id).join(',') },
    });
  }
}
