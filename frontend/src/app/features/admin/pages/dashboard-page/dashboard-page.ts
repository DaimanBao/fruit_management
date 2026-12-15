import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';
import { Order, OrderStatus } from '../../../../core/models/api.model';
import { ManagementApiService } from '../../../../core/services/management-api.service';
import { apiErrorMessage } from '../../../../core/errors/api-error-message';

@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.scss',
})
export class DashboardPageComponent implements OnInit {
  private readonly management = inject(ManagementApiService);

  readonly productCount = signal(0);
  readonly orders = signal<Order[]>([]);
  readonly revenue = signal(0);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  readonly statuses: OrderStatus[] = ['PENDING', 'CONFIRMED', 'SHIPPING', 'COMPLETED', 'CANCELLED'];

  ngOnInit(): void {
    forkJoin({
      products: this.management.products(),
      orders: this.management.allOrders(),
    }).pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: ({ products, orders }) => {
        this.productCount.set(products.length);
        this.orders.set(orders);
        this.revenue.set(orders
          .filter((order) => order.status === 'COMPLETED')
          .reduce((sum, order) => sum + order.totalAmount, 0));
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  countByStatus(status: OrderStatus): number {
    return this.orders().filter((order) => order.status === status).length;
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
