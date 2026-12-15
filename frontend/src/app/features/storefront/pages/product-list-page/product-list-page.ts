import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CartService } from '../../../../core/services/cart.service';
import { CatalogService, getDiscountedPrice } from '../../../../core/services/catalog.service';
import { Category, Pagination, ProductDiscount } from '../../../../core/models/api.model';
import { Fruit } from '../../../../core/models/fruit.model';
import { ClientAuthStore } from '../../../../core/stores/client-auth.store';
import { apiErrorMessage } from '../../../../core/errors/api-error-message';
import { Subject, debounceTime, distinctUntilChanged, finalize } from 'rxjs';

@Component({
  selector: 'app-product-list-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './product-list-page.html',
  styleUrl: './product-list-page.scss',
})
export class ProductListPageComponent implements OnInit {
  private readonly catalog = inject(CatalogService);
  private readonly cart = inject(CartService);
  private readonly auth = inject(ClientAuthStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchChanges = new Subject<string>();

  readonly products = signal<Fruit[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly discount = signal<ProductDiscount | null>(null);
  readonly keyword = signal('');
  readonly categoryId = signal<string | null>(null);
  readonly pagination = signal<Pagination>({ page: 1, limit: 12, totalItems: 0, totalPages: 0 });
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  readonly addingProductIds = signal<ReadonlySet<string>>(new Set());
  readonly cartMessage = signal('');

  ngOnInit(): void {
    this.searchChanges.pipe(
      debounceTime(350),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(() => this.applyFilter());

    this.catalog.getCategories().subscribe({
      next: (categories) => this.categories.set(categories),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
    this.catalog.getActiveDiscount().subscribe({
      next: (discount) => this.discount.set(discount),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
    this.route.queryParamMap.subscribe((params) => {
      this.keyword.set(params.get('search') ?? '');
      this.categoryId.set(params.get('categoryId'));
      this.pagination.update((pagination) => ({
        ...pagination,
        page: Number(params.get('page')) || 1,
      }));
      this.loadProducts();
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

  loadProducts(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.catalog.getProducts({
      page: this.pagination().page,
      limit: this.pagination().limit,
      search: this.keyword().trim() || undefined,
      categoryId: this.categoryId(),
    }).pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: (result) => {
        this.products.set(result.items);
        this.pagination.set(result.pagination);
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  applyFilter(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        search: this.keyword().trim() || null,
        categoryId: this.categoryId(),
        page: null,
      },
    });
  }

  onKeywordChange(keyword: string): void {
    this.keyword.set(keyword);
    this.searchChanges.next(keyword);
  }

  resetFilter(): void {
    this.keyword.set('');
    this.categoryId.set(null);
    this.applyFilter();
  }

  changePage(page: number): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page },
      queryParamsHandling: 'merge',
    });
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

  get pages(): number[] {
    return Array.from({ length: this.pagination().totalPages }, (_, index) => index + 1);
  }

  onImageError(event: Event): void {
    const image = event.target;
    if (image instanceof HTMLImageElement) image.src = '/images/fruit-fallback.svg';
  }
}
