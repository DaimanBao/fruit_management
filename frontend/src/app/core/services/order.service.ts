import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../environment';
import { Order, PagedResult, Voucher } from '../models/api.model';

export interface CheckoutRequest {
  cartItemIds: string[];
  paymentMethod: 'COD' | 'STRIPE';
  voucherCode?: string;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  note?: string;
}

@Injectable({ providedIn: 'root' })
export class OrderService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/client`;

  getCustomerOrders(page = 1): Observable<PagedResult<Order>> {
    const params = new HttpParams().set('page', page).set('limit', 20);
    return this.http.get<PagedResult<Order>>(`${this.baseUrl}/orders`, { params });
  }

  getOrderById(id: string): Observable<Order> {
    return this.http.get<Order>(`${this.baseUrl}/orders/${encodeURIComponent(id)}`);
  }

  cancelOrder(id: string, cancelReason: string): Observable<Order> {
    return this.http.post<Order>(`${this.baseUrl}/orders/${encodeURIComponent(id)}/cancel`, { cancelReason });
  }

  checkout(input: CheckoutRequest): Observable<Order> {
    const headers = new HttpHeaders({ 'Idempotency-Key': crypto.randomUUID() });
    return this.http.post<Order>(`${this.baseUrl}/orders/checkout`, input, { headers });
  }

  listVouchers(): Observable<PagedResult<Voucher>> {
    return this.http.get<PagedResult<Voucher>>(`${this.baseUrl}/promotions/vouchers`, {
      params: new HttpParams().set('page', 1).set('limit', 100),
    });
  }

  previewVoucher(voucherCode: string, items: Array<{
    supplierProductId: string;
    unitPrice: number;
    quantity: number;
  }>): Observable<{
    itemDiscounts: Array<{ supplierProductId: string; discountAmount: number; finalLineAmount: number }>;
    productDiscountAmount: number;
    voucher: { voucherId: string; voucherCode: string; voucherDiscountAmount: number } | null;
    voucherDiscountAmount: number;
    finalMerchandiseAmount: number;
  }> {
    return this.http.post<{
      itemDiscounts: Array<{ supplierProductId: string; discountAmount: number; finalLineAmount: number }>;
      productDiscountAmount: number;
      voucher: { voucherId: string; voucherCode: string; voucherDiscountAmount: number } | null;
      voucherDiscountAmount: number;
      finalMerchandiseAmount: number;
    }>(`${this.baseUrl}/promotions/vouchers/preview`, { voucherCode, items });
  }

  simulatePayment(orderId: string): Observable<unknown> {
    return this.http.post(
      `${environment.apiBaseUrl}/client/payments/orders/${encodeURIComponent(orderId)}/simulate-pay`,
      { outcome: 'SUCCESS' },
    );
  }
}
