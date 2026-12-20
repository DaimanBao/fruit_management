import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../environment';
import { Category, PagedResult, Product, ProductDiscount } from '../models/api.model';
import { Fruit } from '../models/fruit.model';

export interface ProductQuery {
  page: number;
  limit: number;
  search?: string;
  categoryId?: string | null;
  originId?: string | null;
}

export function getDiscountedPrice(
  price: number,
  supplierProductId: string,
  discount: ProductDiscount | null,
): number {
  if (!discount) return price;
  const appliesToProduct = discount.applyToAll ||
    discount.supplierProductIds.includes(supplierProductId);
  return appliesToProduct
    ? Math.round(price * (1 - discount.discountPercent / 100))
    : price;
}

@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl;

  getCategories(): Observable<Category[]> {
    return this.http.get<Category[]>(`${this.baseUrl}/client/categories`);
  }

  getProducts(query: ProductQuery): Observable<PagedResult<Fruit>> {
    let params = new HttpParams().set('page', query.page).set('limit', query.limit);
    if (query.search) params = params.set('search', query.search);
    if (query.categoryId) params = params.set('categoryId', query.categoryId);
    if (query.originId) params = params.set('originId', query.originId);
    return this.http.get<PagedResult<Product>>(`${this.baseUrl}/client/products`, { params }).pipe(
      map((result) => ({ ...result, items: result.items.map(toFruit) })),
    );
  }

  getProductById(id: string): Observable<Fruit> {
    return this.http.get<Product>(`${this.baseUrl}/client/products/${encodeURIComponent(id)}`).pipe(
      map(toFruit),
    );
  }

  getActiveDiscount(): Observable<ProductDiscount | null> {
    return this.http.get<ProductDiscount | null>(`${this.baseUrl}/client/promotions/active-discount`);
  }
}

function toFruit(product: Product): Fruit {
  return {
    id: product.id,
    productId: product.productId,
    supplierId: product.supplierId,
    originId: product.originId,
    categoryId: product.product.category.id,
    name: product.product.name,
    description: product.description ?? '',
    price: product.price,
    stock: product.inventory?.stock ?? 0,
    categoryName: product.product.category.name,
    originName: product.origin.name,
    unitName: product.product.unit.name,
    allowDecimal: product.product.unit.allowDecimal,
    imageUrl: product.images.find((image) => image.isMain)?.imageUrl ?? product.images[0]?.imageUrl ?? '',
  };
}
