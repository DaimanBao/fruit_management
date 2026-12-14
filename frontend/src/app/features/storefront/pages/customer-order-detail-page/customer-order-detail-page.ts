import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Order, OrderStatus } from '../../../../core/models/api.model';
import { OrderService } from '../../../../core/services/order.service';
import { apiErrorMessage } from '../../../../core/errors/api-error-message';
import { finalize } from 'rxjs';

@Component({
  selector: 'app-customer-order-detail-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './customer-order-detail-page.html',
  styleUrl: './customer-order-detail-page.scss',
})
export class CustomerOrderDetailPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly orders = inject(OrderService);

  readonly order = signal<Order | null>(null);
  readonly errorMessage = signal('');
  readonly isLoading = signal(true);
  readonly isCancelling = signal(false);

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      void this.router.navigate(['/orders']);
      return;
    }
    this.orders.getOrderById(id).pipe(
      finalize(() => this.isLoading.set(false)),
    ).subscribe({
      next: (order) => {
        this.order.set(order);
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  cancelOrder(): void {
    const order = this.order();
    if (!order || order.status !== 'PENDING') return;
    this.isCancelling.set(true);
    this.orders.cancelOrder(order.id, 'Cancelled by customer').pipe(
      finalize(() => this.isCancelling.set(false)),
    ).subscribe({
      next: (order) => {
        this.order.set(order);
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
