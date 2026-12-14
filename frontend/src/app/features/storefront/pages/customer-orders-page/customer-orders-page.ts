import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Order, OrderStatus, Pagination } from '../../../../core/models/api.model';
import { OrderService } from '../../../../core/services/order.service';
import { apiErrorMessage } from '../../../../core/errors/api-error-message';
import { finalize } from 'rxjs';

@Component({
  selector: 'app-customer-orders-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './customer-orders-page.html',
  styleUrl: './customer-orders-page.scss',
})
export class CustomerOrdersPageComponent implements OnInit {
  private readonly orders = inject(OrderService);
  readonly customerOrders = signal<Order[]>([]);
  readonly pagination = signal<Pagination>({ page: 1, limit: 20, totalItems: 0, totalPages: 0 });
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');

  ngOnInit(): void {
    this.loadOrders();
  }

  loadOrders(page = 1): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.orders.getCustomerOrders(page).pipe(
      finalize(() => this.isLoading.set(false)),
    ).subscribe({
      next: (result) => {
        this.customerOrders.set(result.items);
        this.pagination.set(result.pagination);
      },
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
}
