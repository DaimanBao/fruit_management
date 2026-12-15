import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Order, OrderStatus } from '../../../../core/models/api.model';
import { ManagementApiService } from '../../../../core/services/management-api.service';
import { apiErrorMessage } from '../../../../core/errors/api-error-message';
import { ConfirmService } from '../../../../core/services/confirm.service';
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
  private readonly confirmations = inject(ConfirmService);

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

  statusName(status: OrderStatus): string {
    const labels: Record<OrderStatus, string> = {
      PENDING: 'Chờ xác nhận',
      CONFIRMED: 'Đã xác nhận',
      SHIPPING: 'Đang giao',
      COMPLETED: 'Hoàn tất',
      CANCELLED: 'Đã hủy',
    };
    return labels[status];
  }

  confirmOrder(): void { this.runOrderAction('confirm'); }
  shipOrder(): void { this.runOrderAction('ship'); }
  completeOrder(): void { this.runOrderAction('complete'); }
  cancelOrder(): void { this.runOrderAction('cancel', 'Cancelled by management'); }

  async confirmCodPayment(): Promise<void> {
    const order = this.selectedOrder();
    if (!order) return;
    this.isWorking.set(true);
    const confirmed = await this.confirmations.confirm({
      title: 'Xác nhận đã thu tiền COD?',
      message: `Xác nhận đã nhận đủ ${order.totalAmount.toLocaleString('vi-VN')} đ cho đơn ${order.orderCode}.`,
      confirmLabel: 'Đã thu tiền',
      tone: 'primary',
    });
    if (!confirmed) {
      this.isWorking.set(false);
      return;
    }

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

  private async runOrderAction(action: 'confirm' | 'ship' | 'complete' | 'cancel', reason?: string): Promise<void> {
    const order = this.selectedOrder();
    if (!order) return;
    this.isWorking.set(true);
    const confirmations = {
      confirm: {
        title: 'Xác nhận đơn hàng?',
        message: `Đơn ${order.orderCode} sẽ được chuyển sang bước chuẩn bị.`,
        confirmLabel: 'Xác nhận đơn',
        tone: 'primary' as const,
      },
      ship: {
        title: 'Chuyển đơn sang giao hàng?',
        message: `Đơn ${order.orderCode} sẽ được đánh dấu đang giao.`,
        confirmLabel: 'Bắt đầu giao',
        tone: 'primary' as const,
      },
      complete: {
        title: 'Hoàn tất đơn hàng?',
        message: `Đơn ${order.orderCode} sẽ được đóng sau khi giao hàng hoàn tất.`,
        confirmLabel: 'Hoàn tất đơn',
        tone: 'primary' as const,
      },
      cancel: {
        title: 'Hủy đơn hàng?',
        message: `Đơn ${order.orderCode} sẽ bị hủy và không thể tiếp tục xử lý.`,
        confirmLabel: 'Hủy đơn',
        tone: 'danger' as const,
      },
    }[action];
    if (!await this.confirmations.confirm(confirmations)) {
      this.isWorking.set(false);
      return;
    }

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
