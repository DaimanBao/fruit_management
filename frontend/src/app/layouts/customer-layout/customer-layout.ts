import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { CartService } from '../../core/services/cart.service';
import { AuthService } from '../../core/services/auth.service';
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
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  searchTerm = '';
  readonly errorMessage = signal('');

  ngOnInit(): void {
    if (this.authStore.isAuthenticated()) {
      this.cart.load().subscribe({
        error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error)),
      });
    }
  }

  onSearch(): void {
    void this.router.navigate(['/products'], { queryParams: { search: this.searchTerm.trim() || null } });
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
