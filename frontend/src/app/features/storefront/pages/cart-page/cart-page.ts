import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CartService } from '../../../../core/services/cart.service';
import { ClientAuthStore } from '../../../../core/stores/client-auth.store';
import { apiErrorMessage } from '../../../../core/errors/api-error-message';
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
  readonly selectedItemIds = signal<ReadonlySet<string>>(new Set());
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

  updateQuantity(itemId: string, quantity: number): void {
    if (!Number.isFinite(quantity) || quantity <= 0) return;
    this.cart.update(itemId, quantity).subscribe({
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  onQuantityChange(event: Event, itemId: string): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    this.updateQuantity(itemId, Number(input.value));
  }

  remove(itemId: string): void {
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
