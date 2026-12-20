import { HttpClient } from '@angular/common/http';
import { computed, Injectable, inject, signal } from '@angular/core';
import { Observable, map, switchMap, tap } from 'rxjs';
import { environment } from '../environment';
import { Cart, CartItem } from '../models/api.model';

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly http = inject(HttpClient);
  private readonly cartState = signal<Cart | null>(null);
  private readonly baseUrl = `${environment.apiBaseUrl}/client/cart`;

  readonly cart = this.cartState.asReadonly();
  readonly items = computed(() => this.cartState()?.items ?? []);
  readonly count = computed(() => this.items().length);
  readonly grandTotal = computed(() => this.items().reduce(
    (total, item) => total + (item.product?.price ?? 0) * item.quantity,
    0,
  ));

  load(): Observable<Cart> {
    return this.http.get<Cart>(this.baseUrl).pipe(tap((cart) => this.cartState.set(cart)));
  }

  add(supplierProductId: string, quantity: number): Observable<CartItem> {
    return this.http.post<CartItem>(`${this.baseUrl}/items`, { supplierProductId, quantity }).pipe(
      switchMap((item) => this.load().pipe(map(() => item))),
    );
  }

  update(itemId: string, quantity: number): Observable<CartItem> {
    return this.http.patch<CartItem>(`${this.baseUrl}/items/${encodeURIComponent(itemId)}`, { quantity }).pipe(
      switchMap((item) => this.load().pipe(map(() => item))),
    );
  }

  remove(itemId: string): Observable<unknown> {
    return this.http.delete(`${this.baseUrl}/items/${encodeURIComponent(itemId)}`).pipe(
      switchMap(() => this.load()),
    );
  }

  clear(): Observable<unknown> {
    return this.http.delete(this.baseUrl).pipe(
      tap(() => this.cartState.set({ id: '', userId: '', items: [] })),
    );
  }

  reset(): void {
    this.cartState.set(null);
  }
}
