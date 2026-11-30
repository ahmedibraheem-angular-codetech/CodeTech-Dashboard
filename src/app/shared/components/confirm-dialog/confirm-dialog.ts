import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  ViewEncapsulation,
  computed,
  signal,
} from '@angular/core';
import { Dialog } from 'primeng/dialog';

import { AppButton } from '../app-button/app-button';

export interface ConfirmSummaryRow {
  label: string;
  value: string;
  chip?: boolean;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  neutral?: boolean;
  featured?: boolean;
  summary?: readonly ConfirmSummaryRow[];
  summaryInset?: boolean;
  emphasis?: string;
}

let nextTitleId = 0;

@Component({
  selector: 'app-confirm-dialog',
  imports: [AppButton, Dialog],
  templateUrl: './confirm-dialog.html',
  styleUrl: './confirm-dialog.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialog {
  readonly titleId = `confirm-title-${++nextTitleId}`;
  readonly visible = signal(false);
  readonly title = signal('');
  readonly message = signal('');
  readonly confirmLabel = signal('');
  readonly cancelLabel = signal('');
  readonly danger = signal(false);
  readonly neutral = signal(false);
  readonly featured = signal(false);
  readonly summary = signal<readonly ConfirmSummaryRow[]>([]);
  readonly summaryInset = signal(false);
  readonly emphasis = signal('');
  readonly messageParts = computed(() => {
    const text = this.message();
    const hit = this.emphasis();
    const at = hit ? text.indexOf(hit) : -1;
    if (at < 0) {
      return { before: text, hit: '', after: '' };
    }
    return { before: text.slice(0, at), hit, after: text.slice(at + hit.length) };
  });
  private pending: ((value: boolean) => void) | undefined;
  private settled = false;

  ask(options: ConfirmOptions): Promise<boolean> {
    this.title.set(options.title);
    this.message.set(options.message);
    this.confirmLabel.set(options.confirmLabel);
    this.cancelLabel.set(options.cancelLabel);
    this.danger.set(options.danger ?? false);
    this.neutral.set(options.neutral ?? false);
    this.featured.set(options.featured ?? false);
    this.summary.set(options.summary ?? []);
    this.summaryInset.set(options.summaryInset ?? false);
    this.emphasis.set(options.emphasis ?? '');
    this.settled = false;
    this.visible.set(true);
    return new Promise((resolve) => {
      this.pending = resolve;
    });
  }

  confirm(): void {
    this.finish(true);
  }

  cancel(): void {
    this.finish(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.visible()) {
      this.cancel();
    }
  }

  onVisible(open: boolean): void {
    this.visible.set(open);
    if (!open) {
      this.finish(false);
    }
  }

  private finish(result: boolean): void {
    if (this.settled) {
      return;
    }
    this.settled = true;
    this.visible.set(false);
    this.pending?.(result);
    this.pending = undefined;
  }
}
