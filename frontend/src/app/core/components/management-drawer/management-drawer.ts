import { Component, ElementRef, HostListener, input, output, ViewChild } from '@angular/core';

@Component({
  selector: 'app-management-drawer',
  standalone: true,
  templateUrl: './management-drawer.html',
  styleUrl: './management-drawer.scss',
})
export class ManagementDrawerComponent {
  readonly open = input(false);
  readonly title = input.required<string>();
  readonly closed = output<void>();

  @ViewChild('panel') private panel?: ElementRef<HTMLElement>;

  dismissBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closed.emit();
  }

  @HostListener('document:keydown', ['$event'])
  handleDialogKeydown(event: KeyboardEvent): void {
    if (!this.open()) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      this.closed.emit();
      return;
    }

    if (event.key !== 'Tab') return;

    const controls = this.panel?.nativeElement.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]',
    );
    if (!controls?.length) return;

    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
}
