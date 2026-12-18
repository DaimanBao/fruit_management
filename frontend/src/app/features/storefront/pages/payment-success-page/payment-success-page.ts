import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { apiErrorMessage } from '../../../../core/errors/api-error-message';
import { OrderService } from '../../../../core/services/order.service';

@Component({
  selector: 'app-payment-success-page',
  imports: [RouterLink, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="payment-result-shell">
      <div class="payment-result-card">
        @if (status() === 'verifying') {
          <div class="spinner-border text-success mb-3" role="status"></div>
          <h1>Đang xác nhận thanh toán...</h1>
          <p class="payment-result-sub">Vui lòng chờ trong giây lát khi hệ thống đối chiếu giao dịch với Stripe.</p>
        } @else if (status() === 'success') {
          <div class="payment-badge payment-badge--success">✓</div>
          <h1>Thanh toán thành công!</h1>
          <p class="payment-result-sub">
            Cảm ơn bạn đã mua sắm tại Fruit Store. Đơn hàng của bạn đã được xác nhận thanh toán.
          </p>

          <div class="payment-summary-box">
            <div class="payment-summary-row">
              <span>Mã đơn hàng</span>
              <strong class="font-monospace">#{{ orderId().slice(0, 8).toUpperCase() }}</strong>
            </div>
            @if (paidAmount() !== null) {
              <div class="payment-summary-row">
                <span>Tổng tiền đã thanh toán</span>
                <strong class="text-success">{{ paidAmount() | number:'1.0-0' }} đ</strong>
              </div>
            }
          </div>

          <p class="payment-countdown">
            Tự động chuyển về trang đơn hàng sau <strong>{{ countdown() }}</strong> giây...
          </p>

          <div class="payment-actions">
            <a routerLink="/orders" class="btn btn-market">Xem đơn hàng</a>
            <a routerLink="/" class="btn btn-outline-secondary">Về trang chủ</a>
          </div>
        } @else {
          <div class="payment-badge payment-badge--error">!</div>
          <h1>Không thể xác nhận thanh toán</h1>
          <p class="text-danger mb-4">{{ errorMessage() }}</p>
          <div class="payment-actions">
            <a routerLink="/orders" class="btn btn-market">Xem đơn hàng</a>
            <a routerLink="/" class="btn btn-outline-secondary">Về trang chủ</a>
          </div>
        }
      </div>
    </section>
  `,
  styles: [`
    .payment-result-shell { max-width: 540px; margin: 3rem auto; padding: 0 1rem; }
    .payment-result-card { background: #fff; border: 1px solid var(--line, #e5e7eb); border-radius: 1.25rem; padding: 2.25rem 1.75rem; text-align: center; box-shadow: 0 1rem 2.5rem rgb(28 45 34 / 7%); }
    .payment-result-card h1 { font-size: 1.6rem; color: var(--leaf-deep, #143625); margin-bottom: .5rem; }
    .payment-result-sub { color: var(--muted, #5c6b61); font-size: .95rem; margin-bottom: 1.5rem; }
    .payment-badge { width: 3.5rem; height: 3.5rem; margin: 0 auto 1rem; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 1.5rem; font-weight: 700; }
    .payment-badge--success { background: #dcfce7; color: #15803d; }
    .payment-badge--error { background: #fee2e2; color: #b91c1c; }
    .payment-summary-box { background: #f8faf9; border: 1px solid var(--line, #e5e7eb); border-radius: .9rem; padding: 1rem 1.15rem; margin-bottom: 1.25rem; text-align: left; }
    .payment-summary-row { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; padding: .3rem 0; font-size: .95rem; }
    .payment-summary-row span { color: var(--muted, #5c6b61); }
    .payment-countdown { color: var(--leaf, #1f5c3a); font-size: .92rem; margin-bottom: 1.5rem; }
    .payment-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: .75rem; }
    .payment-actions .btn { min-width: 150px; border-radius: 999px; padding: .6rem 1.25rem; }
  `],
})
export class PaymentSuccessPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly orders = inject(OrderService);
  private readonly destroyRef = inject(DestroyRef);

  readonly status = signal<'verifying' | 'success' | 'error'>('verifying');
  readonly orderId = signal('');
  readonly paidAmount = signal<number | null>(null);
  readonly errorMessage = signal('');
  readonly countdown = signal(5);

  ngOnInit(): void {
    const orderId = this.route.snapshot.queryParamMap.get('orderId') ?? '';
    const sessionId = this.route.snapshot.queryParamMap.get('session_id') ?? '';
    this.orderId.set(orderId);

    if (!orderId || !sessionId) {
      this.status.set('error');
      this.errorMessage.set('Thiếu thông tin đơn hàng hoặc phiên thanh toán Stripe.');
      return;
    }

    this.orders.verifyStripeCheckout(orderId, sessionId).pipe(
      finalize(() => {
        if (this.status() === 'verifying') {
          this.status.set('error');
        }
      }),
    ).subscribe({
      next: (payment) => {
        if (payment.status === 'PAID') {
          this.paidAmount.set(payment.amount);
          this.status.set('success');
          this.startCountdown();
        } else {
          this.status.set('error');
          this.errorMessage.set('Giao dịch chưa được hoàn tất trên Stripe.');
        }
      },
      error: (error: unknown) => {
        this.status.set('error');
        this.errorMessage.set(apiErrorMessage(error));
      },
    });
  }

  private startCountdown(): void {
    const timer = setInterval(() => {
      const next = this.countdown() - 1;
      this.countdown.set(next);
      if (next <= 0) {
        clearInterval(timer);
        void this.router.navigate(['/orders']);
      }
    }, 1000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }
}
