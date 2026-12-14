import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Order, OrderStatus } from '../../../../core/models/api.model';
import { ManagementApiService } from '../../../../core/services/management-api.service';
import { apiErrorMessage } from '../../../../core/errors/api-error-message';
import { EMPTY, finalize, switchMap, tap } from 'rxjs';

@Component({
  selector: 'app-management-orders-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './management-orders-page.html',
  styleUrl: './management-orders-page.scss',
})
export class ManagementOrdersPageComponent implements OnInit {
  private readonly management = inject(ManagementApiService);

  readonly orders = signal<Order[]>([]);
  readonly selectedOrder = signal<Order | null>(null);
  statusFilter = '';
  search = '';
  readonly isLoading = signal(true);
  readonly isWorking = signal(false);
  readonly isOpeningOrder = signal(false);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  readonly statuses: OrderStatus[] = ['PENDING', 'CONFIRMED', 'SHIPPING', 'COMPLETED', 'CANCELLED'];

  ngOnInit(): void {
    this.loadOrders();
  }

  loadOrders(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.management.orders(this.statusFilter, this.search.trim()).pipe(
      finalize(() => this.isLoading.set(false)),
    ).subscribe({
      next: (result) => {
        this.orders.set(result.items);
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  openOrder(order: Order): void {
    this.isOpeningOrder.set(true);
    this.management.getOrder(order.id).pipe(
      finalize(() => this.isOpeningOrder.set(false)),
    ).subscribe({
      next: (value) => this.selectedOrder.set(value),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  confirmOrder(): void { this.runOrderAction('confirm'); }
  shipOrder(): void { this.runOrderAction('ship'); }
  completeOrder(): void { this.runOrderAction('complete'); }
  cancelOrder(): void { this.runOrderAction('cancel', 'Cancelled by management'); }

  confirmCodPayment(): void {
    const order = this.selectedOrder();
    if (!order) return;
    this.isWorking.set(true);
    this.management.paymentForOrder(order.id).pipe(
      switchMap((result) => {
        const payment = result.items.find((item) => item.method === 'COD');
        if (!payment) {
          this.errorMessage.set('Không tìm thấy giao dịch COD của đơn này.');
          return EMPTY;
        }
        return this.management.confirmCod(payment.id).pipe(
          switchMap(() => this.management.getOrder(order.id)),
          tap((updatedOrder) => {
            this.selectedOrder.set(updatedOrder);
            this.successMessage.set('Đã xác nhận thu tiền COD.');
          }),
          switchMap(() => this.management.orders(this.statusFilter, this.search.trim())),
          tap((updatedOrders) => this.orders.set(updatedOrders.items)),
        );
      }),
      finalize(() => this.isWorking.set(false)),
    ).subscribe({
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  private runOrderAction(action: 'confirm' | 'ship' | 'complete' | 'cancel', reason?: string): void {
    const order = this.selectedOrder();
    if (!order) return;
    this.isWorking.set(true);
    this.management.orderAction(order.id, action, reason).pipe(
      switchMap(() => this.management.getOrder(order.id)),
      tap((updatedOrder) => {
        this.selectedOrder.set(updatedOrder);
        this.successMessage.set('Trạng thái đơn hàng đã được cập nhật.');
      }),
      switchMap(() => this.management.orders(this.statusFilter, this.search.trim())),
      tap((updatedOrders) => this.orders.set(updatedOrders.items)),
      finalize(() => this.isWorking.set(false)),
    ).subscribe({
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }
}
