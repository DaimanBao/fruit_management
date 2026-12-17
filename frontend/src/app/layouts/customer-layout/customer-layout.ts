import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { CartService } from '../../core/services/cart.service';
import { AuthService } from '../../core/services/auth.service';
import { CustomerService } from '../../core/services/customer.service';
import { ClientAuthStore } from '../../core/stores/client-auth.store';
import { apiErrorMessage } from '../../core/errors/api-error-message';

@Component({
  selector: 'app-customer-layout',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './customer-layout.html',
  styleUrl: './customer-layout.scss',
})
export class CustomerLayoutComponent implements OnInit {
  readonly authStore = inject(ClientAuthStore);
  readonly cart = inject(CartService);
  private readonly customers = inject(CustomerService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchChanges = new Subject<string>();

  searchTerm = '';
  readonly errorMessage = signal('');
  readonly accountName = computed(() =>
    this.customers.profile()?.displayName || this.authStore.identity()?.username || 'Tài khoản',
  );
  readonly avatarUrl = computed(() => this.customers.profile()?.image ?? null);
  private lastSearchTerm: string | null = null;

  constructor() {
    effect((onCleanup) => {
      if (!this.authStore.isAuthenticated()) {
        this.customers.profile.set(null);
        this.cart.reset();
        return;
      }

      const cartSubscription = this.cart.load().subscribe({
        error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
      });
      const profileSubscription = this.customers.getProfile().subscribe({
        error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
      });
      onCleanup(() => {
        cartSubscription.unsubscribe();
        profileSubscription.unsubscribe();
      });
    });
  }

  ngOnInit(): void {
    this.searchChanges.pipe(
      debounceTime(350),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((term) => this.navigateToSearch(term));

  }

  onSearchChange(term: string): void {
    this.searchTerm = term;
    this.searchChanges.next(term);
  }

  onSearch(): void {
    this.navigateToSearch(this.searchTerm);
  }

  private navigateToSearch(term: string): void {
    const search = term.trim();
    if (search === this.lastSearchTerm) return;
    this.lastSearchTerm = search;
    void this.router.navigate(['/products'], { queryParams: { search: search || null } });
  }

  logout(): void {
    this.auth.logoutClient().subscribe({
      next: () => void this.router.navigate(['/']),
      error: () => {
        this.authStore.signOut();
        void this.router.navigate(['/']);
      },
    });
  }
}
