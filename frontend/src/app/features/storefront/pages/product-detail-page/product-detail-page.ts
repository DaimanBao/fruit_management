import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CartService } from '../../../../core/services/cart.service';
import { CatalogService, getDiscountedPrice } from '../../../../core/services/catalog.service';
import { ProductDiscount } from '../../../../core/models/api.model';
import { Fruit } from '../../../../core/models/fruit.model';
import { ClientAuthStore } from '../../../../core/stores/client-auth.store';
import { apiErrorMessage } from '../../../../core/errors/api-error-message';
import { finalize } from 'rxjs';

@Component({
  selector: 'app-product-detail-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './product-detail-page.html',
  styleUrl: './product-detail-page.scss',
})
export class ProductDetailPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly catalog = inject(CatalogService);
  private readonly cart = inject(CartService);
  private readonly auth = inject(ClientAuthStore);

  readonly product = signal<Fruit | null>(null);
  readonly discount = signal<ProductDiscount | null>(null);
  readonly quantity = signal(1);
  readonly isLoading = signal(true);
  readonly isAddingToCart = signal(false);
  readonly errorMessage = signal('');
  readonly discountPercent = computed(() => {
    const product = this.product();
    const discount = this.discount();
    return product && discount &&
      (discount.applyToAll || discount.supplierProductIds.includes(product.id))
      ? discount.discountPercent
      : 0;
  });
  readonly discountedPrice = computed(() => {
    const product = this.product();
    return product ? getDiscountedPrice(product.price, product.id, this.discount()) : 0;
  });

  ngOnInit(): void {
    this.catalog.getActiveDiscount().subscribe({
      next: (discount) => this.discount.set(discount),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      void this.router.navigate(['/products']);
      return;
    }
    this.catalog.getProductById(id).pipe(
      finalize(() => this.isLoading.set(false)),
    ).subscribe({
      next: (product) => this.product.set(product),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  plus(): void {
    const product = this.product();
    const quantity = this.quantity();
    if (!product || quantity >= product.stock) return;
    const step = product.allowDecimal ? 0.5 : 1;
    const next = product.allowDecimal
      ? Number(Math.min(product.stock, quantity + step).toFixed(2))
      : Math.min(product.stock, quantity + 1);
    this.quantity.set(next);
  }

  minus(): void {
    const product = this.product();
    const quantity = this.quantity();
    const minQuantity = product?.allowDecimal ? 0.5 : 1;
    if (!product || quantity <= minQuantity) return;
    this.quantity.set(product.allowDecimal
      ? Number(Math.max(minQuantity, quantity - 0.5).toFixed(2))
      : Math.max(1, quantity - 1));
  }

  addToCart(goToCart = false): void {
    const product = this.product();
    if (!product || this.isAddingToCart()) return;
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/auth']);
      return;
    }
    this.isAddingToCart.set(true);
    this.cart.add(product.id, this.quantity()).pipe(
      finalize(() => this.isAddingToCart.set(false)),
    ).subscribe({
      next: () => {
        if (goToCart) void this.router.navigate(['/cart']);
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  onImageError(event: Event): void {
    const image = event.target;
    if (image instanceof HTMLImageElement) image.src = '/images/fruit-fallback.svg';
  }
}
