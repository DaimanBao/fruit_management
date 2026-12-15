import { Injectable, signal } from '@angular/core';

export type ConfirmTone = 'danger' | 'primary';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
}

interface QueuedConfirmation {
  options: ConfirmOptions;
  resolve: (confirmed: boolean) => void;
}

@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly active = signal<ConfirmOptions | null>(null);
  private readonly queue: QueuedConfirmation[] = [];

  confirm(options: ConfirmOptions): Promise<boolean> {
    return new Promise((resolve) => {
      this.queue.push({ options, resolve });
      if (this.queue.length === 1) this.active.set(options);
    });
  }

  respond(confirmed: boolean): void {
    const current = this.queue.shift();
    if (!current) return;

    current.resolve(confirmed);
    this.active.set(this.queue[0]?.options ?? null);
  }
}
