import { Component, ElementRef, HostListener, ViewChild, inject } from '@angular/core';
import { ConfirmService } from '../../services/confirm.service';

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  templateUrl: './confirm-dialog.html',
  styleUrl: './confirm-dialog.scss',
})
export class ConfirmDialogComponent {
  readonly confirmations = inject(ConfirmService);

  @ViewChild('dialogElement') private dialogElement?: ElementRef<HTMLElement>;

  dismissBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.confirmations.respond(false);
  }

  @HostListener('document:keydown', ['$event'])
  handleDialogKeydown(event: KeyboardEvent): void {
    if (!this.confirmations.active()) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      this.confirmations.respond(false);
      return;
    }

    if (event.key !== 'Tab') return;

    const buttons = this.dialogElement?.nativeElement.querySelectorAll<HTMLButtonElement>(
      'button:not(:disabled)',
    );
    if (!buttons?.length) return;

    const firstButton = buttons[0];
    const lastButton = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === firstButton) {
      event.preventDefault();
      lastButton.focus();
    } else if (!event.shiftKey && document.activeElement === lastButton) {
      event.preventDefault();
      firstButton.focus();
    }
  }
}
