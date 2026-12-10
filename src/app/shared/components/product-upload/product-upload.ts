import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import type { AppLanguage } from '../../../core/i18n/language';
import { LanguageService } from '../../../core/services/language.service';
import { ICON_LIBRARY_IDS, iconLibrarySrc } from './icon-library';
import { IMAGE_UPLOAD_TYPES } from '../../utils/image-upload';
import { ObjectUrls } from './object-urls';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatFileMeta(file: File): string {
  const kilobytes = Math.max(1, Math.round(file.size / 1024));
  const date = new Date(file.lastModified);
  const label = `${date.getDate()} ${MONTHS[date.getMonth()]}, ${date.getFullYear()}`;
  return `${kilobytes} KB . ${label}`;
}

@Component({
  selector: 'app-product-upload',
  templateUrl: './product-upload.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductUpload {
  readonly lang = inject(LanguageService);
  private readonly objectUrls = inject(ObjectUrls);
  readonly name = input('');
  readonly url = input('');
  readonly actions = input(true);
  readonly locale = input<AppLanguage | null>(null);

  readonly keyPrefix = input('product');

  readonly clearable = input(false);
  readonly fileRow = input(true);
  readonly picked = output<{ name: string; url: string }>();
  readonly cleared = output<void>();
  protected readonly source = signal<'upload' | 'library'>('upload');
  protected readonly sizeError = signal(false);
  protected readonly typeError = signal(false);
  protected readonly dragging = signal(false);
  protected readonly fileMeta = signal('');

  protected readonly icons = ICON_LIBRARY_IDS;

  private ownedByControl = '';
  private measuredUrl = '';
  private lastLocale: AppLanguage | null | undefined = undefined;
  private lastBound: string | null = null;

  constructor() {
    effect(() => {
      if (this.url() !== this.measuredUrl) {
        this.fileMeta.set('');
      }
    });

    effect(() => {
      const currentLocale = this.locale();
      const bound = this.url();
      const localeChanged = currentLocale !== this.lastLocale;
      const boundChanged = bound !== this.lastBound;
      this.lastLocale = currentLocale;
      this.lastBound = bound;
      if (bound !== this.ownedByControl) {
        this.ownedByControl = bound.startsWith('blob:') ? bound : '';
      }
      if (localeChanged) {
        this.sizeError.set(false);
        this.typeError.set(false);
        this.source.set(bound.startsWith('icon:') ? 'library' : 'upload');
      } else if (boundChanged && bound.startsWith('icon:')) {
        this.source.set('library');
      } else if (boundChanged && bound) {
        this.source.set('upload');
      }
    });
  }

  protected copy(suffix: string): string {
    const key = `${this.keyPrefix()}.${suffix}`;
    return this.lang.lookup(key, this.locale() ?? this.lang.language()) ?? key;
  }

  protected hasMedia(): boolean {
    return this.url().length > 0;
  }

  protected imageFile(): boolean {
    const url = this.url();
    return url.length > 0 && !url.startsWith('icon:');
  }

  protected iconName(): string | null {
    const url = this.url();
    return url.startsWith('icon:') ? url.slice(5) : null;
  }

  protected iconSrc(id: string): string {
    return iconLibrarySrc(id);
  }

  protected choose(event: Event): void {
    const target = event.target;
    const file = target instanceof HTMLInputElement ? target.files?.[0] : undefined;
    if (target instanceof HTMLInputElement) {
      target.value = '';
    }
    this.acceptFile(file);
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  protected onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    this.acceptFile(event.dataTransfer?.files?.[0]);
  }

  protected clear(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.sizeError.set(false);
    this.typeError.set(false);
    this.measuredUrl = '';
    this.fileMeta.set('');
    this.replaceOwned('');
    this.source.set('upload');
    this.cleared.emit();
  }

  private acceptFile(file: File | undefined): void {
    if (!file) {
      return;
    }
    if (!IMAGE_UPLOAD_TYPES.includes(file.type)) {
      this.sizeError.set(false);
      this.typeError.set(true);
      return;
    }
    this.typeError.set(false);
    if (file.size > MAX_IMAGE_BYTES) {
      this.sizeError.set(true);
      return;
    }
    this.sizeError.set(false);
    const url = this.objectUrls.create(file);
    this.measuredUrl = url;
    this.fileMeta.set(formatFileMeta(file));
    this.replaceOwned(url);
    this.picked.emit({ name: file.name, url });
  }

  private replaceOwned(next: string): void {
    const previous = new Set<string>();
    if (this.ownedByControl) {
      previous.add(this.ownedByControl);
    }
    const current = this.url();
    if (current.startsWith('blob:')) {
      previous.add(current);
    }
    for (const url of previous) {
      if (url !== next) {
        this.objectUrls.release(url);
      }
    }
    this.ownedByControl = next;
  }

  protected open(input: HTMLInputElement): void {
    input.click();
  }

  protected pickIcon(icon: string): void {
    this.sizeError.set(false);
    this.typeError.set(false);
    this.measuredUrl = '';
    this.fileMeta.set('');
    this.replaceOwned('');
    this.source.set('library');
    this.picked.emit({ name: icon, url: `icon:${icon}` });
  }

  protected iconSelected(icon: string): boolean {
    return this.url() === `icon:${icon}`;
  }
}
