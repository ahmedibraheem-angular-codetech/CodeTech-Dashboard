import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

export type AppImagePriority = 'high' | 'auto' | 'low';

@Component({
  selector: 'app-image',
  templateUrl: './app-image.html',
  styleUrl: './app-image.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppImage {
  readonly src = input('');
  readonly alt = input('');
  readonly width = input<number | null>(null);
  readonly height = input<number | null>(null);
  readonly priority = input<AppImagePriority>('auto');
  readonly eager = input(false);
  readonly fallback = input('');
  readonly imageClass = input('');

  private readonly failed = signal(false);
  private readonly ready = signal(false);

  protected readonly source = computed(() => {
    if (this.failed()) {
      return this.fallback().trim();
    }
    return this.src().trim() || this.fallback().trim();
  });

  protected readonly visible = computed(() => this.source().length > 0);

  protected readonly loading = computed(() => !this.ready());

  protected readonly loadingMode = computed(() =>
    this.eager() || this.priority() === 'high' ? 'eager' : 'lazy',
  );

  protected readonly highPriority = computed(() => (this.priority() === 'high' ? 'high' : null));

  protected onLoad(): void {
    this.ready.set(true);
  }

  protected onError(): void {
    const fallback = this.fallback().trim();
    if (!this.failed() && fallback.length > 0 && fallback !== this.src().trim()) {
      this.failed.set(true);
      this.ready.set(false);
      return;
    }
    this.ready.set(true);
  }
}
