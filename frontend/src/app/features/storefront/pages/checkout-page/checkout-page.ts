import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CartService } from '../../../../core/services/cart.service';
import { CustomerService } from '../../../../core/services/customer.service';
import { OrderService } from '../../../../core/services/order.service';
import { Voucher } from '../../../../core/models/api.model';
import { apiErrorMessage } from '../../../../core/errors/api-error-message';
import { EMPTY, catchError, finalize, map, of, switchMap, tap } from 'rxjs';

@Component({
  selector: 'app-checkout-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './checkout-page.html',
  styleUrl: './checkout-page.scss',
})
export class CheckoutPageComponent implements OnInit {
  readonly cart = inject(CartService);
  private readonly orders = inject(OrderService);
  private readonly customers = inject(CustomerService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly selectedItemIds = signal<string[]>([]);
  readonly vouchers = signal<Voucher[]>([]);
  voucherCode = '';
  paymentMethod: 'COD' | 'STRIPE' = 'COD';
  readonly form = signal({ customerName: '', customerPhone: '', shippingAddress: '', note: '' });
  readonly previewResult = signal<{
    productDiscountAmount: number;
    voucherDiscountAmount: number;
    finalMerchandiseAmount: number;
  } | null>(null);
  readonly isLoading = signal(true);
  readonly isSubmitting = signal(false);
  readonly errorMessage = signal('');

  ngOnInit(): void {
    this.selectedItemIds.set((this.route.snapshot.queryParamMap.get('items') ?? '')
      .split(',')
      .filter(Boolean));
    this.cart.load().pipe(
      switchMap(() => this.customers.getProfile()),
      tap((profile) => {
        this.form.set({
          customerName: profile.displayName,
          customerPhone: profile.phone ?? '',
          shippingAddress: profile.address ?? '',
          note: '',
        });
      }),
      catchError((error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error));
        return EMPTY;
      }),
      finalize(() => {
        if (!this.selectedItemIds().length) {
          this.selectedItemIds.set(this.cart.items().map((item) => item.id));
        }
        this.isLoading.set(false);
        this.previewVoucher();
      }),
    ).subscribe();
    this.orders.listVouchers().subscribe({
      next: (result) => this.vouchers.set(result.items),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  get selectedItems() {
    return this.cart.items().filter((item) => this.selectedItemIds().includes(item.id));
  }

  get subtotal(): number {
    return this.selectedItems.reduce(
      (sum, item) => sum + (item.product?.price ?? 0) * item.quantity,
      0,
    );
  }

  get productDiscount(): number {
    return this.previewResult()?.productDiscountAmount ?? 0;
  }

  get voucherDiscount(): number {
    return this.previewResult()?.voucherDiscountAmount ?? 0;
  }

  get total(): number {
    return this.previewResult()?.finalMerchandiseAmount ?? this.subtotal;
  }

  previewVoucher(): void {
    const items = this.selectedItems.flatMap((item) => item.product
      ? [{
          supplierProductId: item.supplierProductId,
          unitPrice: item.product.price,
          quantity: item.quantity,
        }]
      : []);
    if (!items.length) {
      this.previewResult.set(null);
      return;
    }
    this.orders.previewVoucher(this.voucherCode.trim() || null, items).subscribe({
      next: (preview) => this.previewResult.set(preview),
      error: (error: unknown) => {
        this.previewResult.set(null);
        this.errorMessage.set(apiErrorMessage(error));
      },
    });
  }

  get selectedVoucher() {
    return this.voucherCode ? (this.vouchers().find((v) => v.code === this.voucherCode) ?? null) : null;
  }

  placeOrder(): void {
    if (!this.selectedItems.length || this.selectedItems.some((item) => !item.isAvailable)) {
      this.errorMessage.set('Vui lòng kiểm tra các mặt hàng đã chọn trước khi đặt hàng.');
      return;
    }
    this.isSubmitting.set(true);
    this.errorMessage.set('');
    this.orders.checkout({
      cartItemIds: this.selectedItemIds(),
      paymentMethod: this.paymentMethod,
      voucherCode: this.voucherCode.trim() || undefined,
      customerName: this.form().customerName,
      customerPhone: this.form().customerPhone,
      shippingAddress: this.form().shippingAddress,
      note: this.form().note.trim() || undefined,
    }).pipe(
      switchMap((order) => this.cart.load().pipe(
        catchError(() => of(null)),
        map(() => order),
      )),
      switchMap((order) => this.paymentMethod === 'STRIPE'
        ? this.orders.createStripeCheckout(order.id).pipe(
            map((session) => ({ order, checkoutUrl: session.checkoutUrl })),
            catchError(() => this.orders.simulatePayment(order.id).pipe(
              map(() => ({ order, checkoutUrl: null as string | null })),
              catchError(() => of({ order, checkoutUrl: null as string | null })),
            )),
          )
        : of({ order, checkoutUrl: null as string | null })),
      finalize(() => this.isSubmitting.set(false)),
    ).subscribe({
      next: ({ order, checkoutUrl }) => {
        if (checkoutUrl) {
          window.location.href = checkoutUrl;
          return;
        }
        void this.router.navigate(['/orders', order.id]);
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
    });
  }

  updateForm(field: 'customerName' | 'customerPhone' | 'shippingAddress' | 'note', value: string): void {
    this.form.update((form) => ({ ...form, [field]: value }));
  }
}
