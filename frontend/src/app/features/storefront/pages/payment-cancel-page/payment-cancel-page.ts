import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

@Component({
  selector: 'app-payment-cancel-page',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="payment-result-shell">
      <div class="payment-result-card">
        <div class="payment-badge payment-badge--cancel">✕</div>
        <h1>Giao dịch đã bị hủy</h1>
        <p class="payment-result-sub">
          Bạn đã hủy thanh toán trên Stripe hoặc phiên thanh toán chưa hoàn tất. Đơn hàng của bạn vẫn được lưu ở trạng thái chờ thanh toán.
        </p>

        <div class="payment-actions">
          @if (orderId()) {
            <a [routerLink]="['/orders', orderId()]" class="btn btn-market">Xem chi tiết đơn hàng</a>
          }
          <a routerLink="/orders" class="btn btn-outline-secondary">Danh sách đơn hàng</a>
        </div>
      </div>
    </section>
  `,
  styles: [`
    .payment-result-shell { max-width: 540px; margin: 3rem auto; padding: 0 1rem; }
    .payment-result-card { background: #fff; border: 1px solid var(--line, #e5e7eb); border-radius: 1.25rem; padding: 2.25rem 1.75rem; text-align: center; box-shadow: 0 1rem 2.5rem rgb(28 45 34 / 7%); }
    .payment-result-card h1 { font-size: 1.6rem; color: var(--leaf-deep, #143625); margin-bottom: .5rem; }
    .payment-result-sub { color: var(--muted, #5c6b61); font-size: .95rem; margin-bottom: 1.5rem; }
    .payment-badge { width: 3.5rem; height: 3.5rem; margin: 0 auto 1rem; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 1.5rem; font-weight: 700; }
    .payment-badge--cancel { background: #fef3c7; color: #b45309; }
    .payment-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: .75rem; }
    .payment-actions .btn { min-width: 150px; border-radius: 999px; padding: .6rem 1.25rem; }
  `],
})
export class PaymentCancelPageComponent {
  private readonly route = inject(ActivatedRoute);
  readonly orderId = signal(this.route.snapshot.queryParamMap.get('orderId') ?? '');
}
