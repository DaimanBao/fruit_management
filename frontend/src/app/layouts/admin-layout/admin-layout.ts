import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ManagementAuthStore } from '../../core/stores/management-auth.store';

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './admin-layout.html',
  styleUrl: './admin-layout.scss',
})
export class AdminLayoutComponent {
  readonly authStore = inject(ManagementAuthStore);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  logout(): void {
    this.auth.logoutManagement().subscribe({
      next: () => void this.router.navigate(['/management/login']),
      error: () => {
        this.authStore.signOut();
        void this.router.navigate(['/management/login']);
      },
    });
  }
}
