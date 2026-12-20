import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable, expand, reduce } from 'rxjs';
import { environment } from '../environment';
import {
  Category, Order, Origin, PagedResult, Payment, Product, ProductDiscount, Supplier, Unit, Voucher,
} from '../models/api.model';
import { MasterProduct, ManagementAccount } from '../models/management.model';

@Injectable({ providedIn: 'root' })
export class ManagementApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/management`;

  categories(): Observable<Category[]> { return this.http.get<Category[]>(`${this.baseUrl}/categories`); }
  units(): Observable<Unit[]> { return this.http.get<Unit[]>(`${this.baseUrl}/units`); }
  origins(): Observable<Origin[]> { return this.http.get<Origin[]>(`${this.baseUrl}/origins`); }
  suppliers(): Observable<Supplier[]> { return this.http.get<Supplier[]>(`${this.baseUrl}/suppliers`); }
  products(): Observable<MasterProduct[]> { return this.http.get<MasterProduct[]>(`${this.baseUrl}/products`); }

  supplierProducts(search = ''): Observable<PagedResult<Product>> {
    let params = new HttpParams().set('page', 1).set('limit', 100);
    if (search) params = params.set('search', search);
    return this.http.get<PagedResult<Product>>(`${this.baseUrl}/supplier-products`, { params });
  }

  createCategory(name: string): Observable<Category> {
    return this.http.post<Category>(`${this.baseUrl}/categories`, { name });
  }
  updateCategory(id: string, input: Partial<Category>): Observable<Category> {
    return this.http.patch<Category>(`${this.baseUrl}/categories/${encodeURIComponent(id)}`, input);
  }
  deleteCategory(id: string): Observable<unknown> {
    return this.http.delete(`${this.baseUrl}/categories/${encodeURIComponent(id)}`);
  }

  createProduct(input: { name: string; categoryId: string; unitId: string }): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/products`, input);
  }
  updateProduct(id: string, input: { name?: string; categoryId?: string; unitId?: string; isActive?: boolean }): Observable<unknown> {
    return this.http.patch(`${this.baseUrl}/products/${encodeURIComponent(id)}`, input);
  }
  deleteProduct(id: string): Observable<unknown> {
    return this.http.delete(`${this.baseUrl}/products/${encodeURIComponent(id)}`);
  }

  createSupplier(input: Omit<Supplier, 'id' | 'isActive'>): Observable<Supplier> {
    return this.http.post<Supplier>(`${this.baseUrl}/suppliers`, input);
  }
  updateSupplier(id: string, input: Partial<Omit<Supplier, 'id' | 'code'>>): Observable<Supplier> {
    return this.http.patch<Supplier>(`${this.baseUrl}/suppliers/${encodeURIComponent(id)}`, input);
  }
  deleteSupplier(id: string): Observable<unknown> {
    return this.http.delete(`${this.baseUrl}/suppliers/${encodeURIComponent(id)}`);
  }

  createSupplierProduct(input: {
    productId: string; supplierId: string; originId: string; sku?: string;
    description?: string; costPrice: number; price: number; initialStock: number;
  }): Observable<Product> {
    return this.http.post<Product>(`${this.baseUrl}/supplier-products`, input);
  }
  updateSupplierProduct(id: string, input: { originId?: string; description?: string | null; costPrice?: number; price?: number; isActive?: boolean }): Observable<Product> {
    return this.http.patch<Product>(`${this.baseUrl}/supplier-products/${encodeURIComponent(id)}`, input);
  }
  deleteSupplierProduct(id: string): Observable<unknown> {
    return this.http.delete(`${this.baseUrl}/supplier-products/${encodeURIComponent(id)}`);
  }
  updateInventory(id: string, input: { stock: number; minStock: number; maxStock: number }): Observable<unknown> {
    return this.http.put(`${this.baseUrl}/supplier-products/${encodeURIComponent(id)}/inventory`, input);
  }

  orders(status?: string, search = ''): Observable<PagedResult<Order>> {
    return this.ordersPage(status, search, 1);
  }

  allOrders(): Observable<Order[]> {
    return this.ordersPage(undefined, '', 1).pipe(
      expand((result) => result.pagination.page < result.pagination.totalPages
        ? this.ordersPage(undefined, '', result.pagination.page + 1)
        : EMPTY),
      reduce((orders, result) => orders.concat(result.items), [] as Order[]),
    );
  }

  private ordersPage(status?: string, search = '', page = 1): Observable<PagedResult<Order>> {
    let params = new HttpParams().set('page', page).set('limit', 100);
    if (status) params = params.set('status', status);
    if (search) params = params.set('search', search);
    return this.http.get<PagedResult<Order>>(`${this.baseUrl}/orders`, { params });
  }
  getOrder(id: string): Observable<Order> {
    return this.http.get<Order>(`${this.baseUrl}/orders/${encodeURIComponent(id)}`);
  }
  orderAction(id: string, action: 'confirm' | 'ship' | 'complete' | 'cancel', cancelReason?: string): Observable<Order> {
    const body = action === 'cancel' ? { cancelReason: cancelReason ?? 'Cancelled by management' } : {};
    return this.http.post<Order>(`${this.baseUrl}/orders/${encodeURIComponent(id)}/${action}`, body);
  }
  paymentForOrder(orderId: string): Observable<PagedResult<Payment>> {
    const params = new HttpParams().set('orderId', orderId).set('page', 1).set('limit', 20);
    return this.http.get<PagedResult<Payment>>(`${this.baseUrl}/payments`, { params });
  }
  confirmCod(paymentId: string): Observable<Payment> {
    return this.http.post<Payment>(`${this.baseUrl}/payments/${encodeURIComponent(paymentId)}/confirm-cod`, {});
  }

  productDiscounts(): Observable<PagedResult<ProductDiscount>> {
    return this.http.get<PagedResult<ProductDiscount>>(`${this.baseUrl}/promotions/product-discounts`, {
      params: new HttpParams().set('page', 1).set('limit', 100),
    });
  }
  createProductDiscount(input: {
    code: string; name: string; description?: string | null; discountPercent: number;
    applyToAll: boolean; supplierProductIds?: string[]; startAt: string; endAt: string;
  }): Observable<ProductDiscount> {
    return this.http.post<ProductDiscount>(`${this.baseUrl}/promotions/product-discounts`, input);
  }
  updateProductDiscount(id: string, input: {
    code?: string; name?: string; description?: string | null; discountPercent?: number;
    applyToAll?: boolean; supplierProductIds?: string[]; startAt?: string; endAt?: string; isActive?: boolean;
  }): Observable<ProductDiscount> {
    return this.http.patch<ProductDiscount>(`${this.baseUrl}/promotions/product-discounts/${id}`, input);
  }
  deleteProductDiscount(id: string): Observable<ProductDiscount> {
    return this.http.delete<ProductDiscount>(`${this.baseUrl}/promotions/product-discounts/${id}`);
  }
  restoreProductDiscount(id: string): Observable<ProductDiscount> {
    return this.http.post<ProductDiscount>(`${this.baseUrl}/promotions/product-discounts/${id}/restore`, {});
  }
  vouchers(): Observable<PagedResult<Voucher>> {
    return this.http.get<PagedResult<Voucher>>(`${this.baseUrl}/promotions/vouchers`, {
      params: new HttpParams().set('page', 1).set('limit', 100),
    });
  }
  createVoucher(input: {
    code: string; name: string; discountAmount: number; minOrderAmount: number;
    usageLimit: number; perUserLimit: number; startAt: string; endAt: string;
  }): Observable<Voucher> {
    return this.http.post<Voucher>(`${this.baseUrl}/promotions/vouchers`, input);
  }
  updateVoucher(id: string, input: {
    code?: string; name?: string; discountAmount?: number; minOrderAmount?: number;
    usageLimit?: number; perUserLimit?: number; startAt?: string; endAt?: string; isActive?: boolean;
  }): Observable<Voucher> {
    return this.http.patch<Voucher>(`${this.baseUrl}/promotions/vouchers/${id}`, input);
  }
  deleteVoucher(id: string): Observable<Voucher> {
    return this.http.delete<Voucher>(`${this.baseUrl}/promotions/vouchers/${id}`);
  }
  restoreVoucher(id: string): Observable<Voucher> {
    return this.http.post<Voucher>(`${this.baseUrl}/promotions/vouchers/${id}/restore`, {});
  }

  staffList(search = '', page = 1): Observable<PagedResult<ManagementAccount>> {
    let params = new HttpParams().set('page', page).set('limit', 50);
    if (search) params = params.set('search', search);
    return this.http.get<PagedResult<ManagementAccount>>(`${this.baseUrl}/staff`, { params });
  }
  createStaff(input: {
    username: string; password: string; fullName: string; phone?: string | null; email?: string | null;
  }): Observable<ManagementAccount> {
    return this.http.post<ManagementAccount>(`${this.baseUrl}/staff`, input);
  }
  updateStaff(id: string, input: {
    fullName?: string; phone?: string | null; email?: string | null; address?: string | null;
  }): Observable<ManagementAccount> {
    return this.http.patch<ManagementAccount>(`${this.baseUrl}/staff/${encodeURIComponent(id)}`, input);
  }
  resetStaffPassword(id: string, newPassword: string): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/staff/${encodeURIComponent(id)}/reset-password`, { newPassword });
  }
  banStaff(id: string): Observable<ManagementAccount> {
    return this.http.post<ManagementAccount>(`${this.baseUrl}/staff/${encodeURIComponent(id)}/ban`, {});
  }
  unbanStaff(id: string): Observable<ManagementAccount> {
    return this.http.post<ManagementAccount>(`${this.baseUrl}/staff/${encodeURIComponent(id)}/unban`, {});
  }
  deleteStaff(id: string): Observable<unknown> {
    return this.http.delete(`${this.baseUrl}/staff/${encodeURIComponent(id)}`);
  }

  customerList(search = '', page = 1): Observable<PagedResult<ManagementAccount>> {
    let params = new HttpParams().set('page', page).set('limit', 50);
    if (search) params = params.set('search', search);
    return this.http.get<PagedResult<ManagementAccount>>(`${this.baseUrl}/customers`, { params });
  }
  banCustomer(id: string): Observable<ManagementAccount> {
    return this.http.post<ManagementAccount>(`${this.baseUrl}/customers/${encodeURIComponent(id)}/ban`, {});
  }
  unbanCustomer(id: string): Observable<ManagementAccount> {
    return this.http.post<ManagementAccount>(`${this.baseUrl}/customers/${encodeURIComponent(id)}/unban`, {});
  }
}
