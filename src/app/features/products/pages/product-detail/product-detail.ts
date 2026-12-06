import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
  type WritableSignal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';

import { loadFailureStatus } from '../../../../core/http/api-error';
import type { AppLanguage } from '../../../../core/i18n/translations';
import { BreadcrumbService } from '../../../../core/services/breadcrumb.service';
import { LanguageService } from '../../../../core/services/language.service';
import { NetworkStatusService } from '../../../../core/services/network-status.service';
import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { PageTabs, type PageTab } from '../../../../shared/components/page-tabs/page-tabs';
import { StateView } from '../../../../shared/components/state-view/state-view';
import { HasPermissionDirective } from '../../../../shared/directives/has-permission.directive';
import { ProductDetailFaq } from '../../components/product-detail-faq/product-detail-faq';
import { ProductDetailIdentity } from '../../components/product-detail-identity/product-detail-identity';
import { ProductDetailInfo } from '../../components/product-detail-info/product-detail-info';
import { ProductDetailOffer } from '../../components/product-detail-offer/product-detail-offer';
import { ProductDetailSectors } from '../../components/product-detail-sectors/product-detail-sectors';
import { ProductDetailUnits } from '../../components/product-detail-units/product-detail-units';
import { readLocale, type LocaleText, type Product } from '../../models/product.model';
import { ProductsService } from '../../services/products.service';
import type { ProductDetailRemovable, ProductDetailRemoveEvent } from './product-detail.types';

@Component({
  selector: 'app-product-detail',
  imports: [
    RouterLink,
    PageHeader,
    PageTabs,
    StateView,
    ConfirmDialog,
    ProductDetailInfo,
    ProductDetailSectors,
    ProductDetailOffer,
    ProductDetailUnits,
    ProductDetailIdentity,
    ProductDetailFaq,
    HasPermissionDirective,
  ],
  templateUrl: './product-detail.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductDetailPage {
  private readonly api = inject(ProductsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly breadcrumbs = inject(BreadcrumbService);
  private readonly messages = inject(MessageService);
  private readonly network = inject(NetworkStatusService);
  private readonly confirm = viewChild.required(ConfirmDialog);
  private loadSeq = 0;
  readonly lang = inject(LanguageService);
  readonly id = input.required<string>();
  readonly locale = computed(() => this.lang.language());
  readonly item = signal<Product | null>(null);
  readonly status = signal<'loading' | 'ready' | 'missing' | 'error' | 'offline'>('loading');
  readonly tab = signal('info');
  readonly statIndex = signal(0);
  readonly unitIndex = signal(0);
  readonly identityIndex = signal(0);
  readonly tabs: readonly PageTab[] = [
    { id: 'info', labelKey: 'product.step.info' },
    { id: 'sectors', labelKey: 'product.step.sectors' },
    { id: 'offer', labelKey: 'product.detail.offerTools' },
    { id: 'units', labelKey: 'product.detail.unitsFeatures' },
    { id: 'identity', labelKey: 'product.step.identity' },
    { id: 'faq', labelKey: 'product.step.faq' },
  ];

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.load(id));
    });
    effect(() => {
      const current = this.item();
      const url = untracked(() => this.router.url.split('?')[0]);
      if (current) {
        this.breadcrumbs.setLabel(url, this.text(current.name));
      }
    });
    this.destroyRef.onDestroy(() => {
      this.breadcrumbs.clearLabel(this.router.url.split('?')[0]);
    });
  }

  protected text(value: LocaleText): string {
    return readLocale(value, this.locale());
  }

  protected selectTab(value: string | number | undefined): void {
    if (typeof value === 'string') {
      this.tab.set(value);
    }
  }

  protected async copyCode(code: string): Promise<void> {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API is unavailable');
      }
      await navigator.clipboard.writeText(code);
    } catch {
      this.messages.add({ severity: 'error', summary: this.lang.t('common.error') });
      return;
    }
    this.messages.add({ severity: 'success', summary: this.lang.t('product.codeCopied') });
  }

  protected openEditor(): void {
    const product = this.item();
    if (!product) {
      return;
    }
    void this.router.navigate(['/products', product.id, 'edit']);
  }

  protected async onRemoveItem(event: ProductDetailRemoveEvent): Promise<void> {
    if ((this.item()?.[event.list]?.length ?? 0) < 2) {
      return;
    }
    const accepted = await this.confirm().ask({
      title: this.lang.t('product.detail.deleteItemTitle'),
      message: this.lang.t('product.detail.deleteItemMessage'),
      confirmLabel: this.lang.t('about.delete'),
      cancelLabel: this.lang.t('common.cancel'),
      danger: true,
    });
    if (!accepted) {
      return;
    }
    this.removeItem(event.list, event.index);
  }

  protected removeItem(key: ProductDetailRemovable, index: number): void {
    const product = this.item();
    const list = product?.[key];
    if (!product || !list || list.length < 2) {
      return;
    }
    const nextList = list.filter((_, itemIndex) => itemIndex !== index);
    const next = { ...product, [key]: nextList };
    this.item.set(next);
    const selected = this.selection(key);
    const previousSelection = selected?.();
    if (selected) {
      if (selected() >= nextList.length) {
        selected.set(Math.max(0, nextList.length - 1));
      } else if (index < selected()) {
        selected.update((current) => current - 1);
      }
    }
    this.api
      .save(next)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        error: () => {
          this.messages.add({ severity: 'error', summary: this.lang.t('common.error') });
          if (this.item()?.id !== product.id) {
            return;
          }
          if (this.item() === next) {
            this.item.set(product);
            if (selected && previousSelection !== undefined) {
              selected.set(previousSelection);
            }
            return;
          }
          // Another edit was applied on top of this one, so reverting only this item is not
          // possible: reload the server copy instead.
          this.load(product.id);
        },
      });
  }

  private selection(key: ProductDetailRemovable): WritableSignal<number> | undefined {
    if (key === 'stats') {
      return this.statIndex;
    }
    if (key === 'units') {
      return this.unitIndex;
    }
    if (key === 'identity') {
      return this.identityIndex;
    }
    return undefined;
  }

  protected async removeProduct(): Promise<void> {
    const product = this.item();
    if (!product) {
      return;
    }
    const accepted = await this.confirm().ask({
      title: this.lang.t('product.deleteTitle'),
      message: this.lang.t('product.deleteMessage'),
      confirmLabel: this.lang.t('about.delete'),
      cancelLabel: this.lang.t('common.cancel'),
      danger: true,
    });
    if (!accepted) {
      return;
    }
    this.api
      .remove(product.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.messages.add({ severity: 'success', summary: this.lang.t('product.deleted') });
          void this.router.navigate(['/products']);
        },
        error: () => {
          this.messages.add({ severity: 'error', summary: this.lang.t('common.error') });
        },
      });
  }

  protected retry(): void {
    this.load(this.id());
  }

  private load(id: string): void {
    const seq = ++this.loadSeq;
    this.status.set('loading');
    this.statIndex.set(0);
    this.unitIndex.set(0);
    this.identityIndex.set(0);
    this.api
      .get(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (product) => {
          if (seq !== this.loadSeq) {
            return;
          }
          this.item.set(product);
          this.status.set(product ? 'ready' : 'missing');
        },
        error: (error: unknown) => {
          if (seq !== this.loadSeq) {
            return;
          }
          this.item.set(null);
          this.status.set(loadFailureStatus(error, this.network.online()));
        },
      });
  }
}
