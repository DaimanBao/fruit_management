import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { CartService } from '../../../../core/services/cart.service';
import { CatalogService, getDiscountedPrice } from '../../../../core/services/catalog.service';
import { Fruit } from '../../../../core/models/fruit.model';
import { ClientAuthStore } from '../../../../core/stores/client-auth.store';
import { apiErrorMessage } from '../../../../core/errors/api-error-message';
import { ProductDiscount } from '../../../../core/models/api.model';

@Component({
  selector: 'app-home-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './home-page.html',
  styleUrl: './home-page.scss',
})
export class HomePageComponent implements OnInit {
  private readonly catalog = inject(CatalogService);
  private readonly cart = inject(CartService);
  private readonly auth = inject(ClientAuthStore);
  private readonly router = inject(Router);

  readonly products = signal<Fruit[]>([]);
  readonly categories = signal<Array<{ id: string; name: string }>>([]);
  readonly discount = signal<ProductDiscount | null>(null);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  readonly addingProductIds = signal<ReadonlySet<string>>(new Set());
  readonly cartMessage = signal('');

  ngOnInit(): void {
    this.catalog.getProducts({ page: 1, limit: 4 }).pipe(
      finalize(() => this.isLoading.set(false)),
    ).subscribe({
      next: (result) => {
        this.products.set(result.items);
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
    this.catalog.getCategories().subscribe({
      next: (categories) => this.categories.set(categories),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
    this.catalog.getActiveDiscount().subscribe({
      next: (discount) => this.discount.set(discount),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  discountPercent(product: Fruit): number {
    const discount = this.discount();
    if (!discount) return 0;
    return discount.applyToAll || discount.supplierProductIds.includes(product.id)
      ? discount.discountPercent
      : 0;
  }

  discountedPrice(product: Fruit): number {
    return getDiscountedPrice(product.price, product.id, this.discount());
  }

  addToCart(product: Fruit): void {
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/auth']);
      return;
    }
    this.addingProductIds.update((ids) => new Set(ids).add(product.id));
    this.cart.add(product.id, 1).pipe(
      finalize(() => this.addingProductIds.update((ids) => {
        const next = new Set(ids);
        next.delete(product.id);
        return next;
      })),
    ).subscribe({
      next: () => this.cartMessage.set(`${product.name} đã được thêm vào giỏ hàng.`),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  buyNow(product: Fruit): void {
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/auth']);
      return;
    }
    this.cart.add(product.id, 1).subscribe({
      next: () => void this.router.navigate(['/cart']),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  onImageError(event: Event): void {
    const image = event.target;
    if (image instanceof HTMLImageElement) image.src = '/images/fruit-fallback.svg';
  }
}
