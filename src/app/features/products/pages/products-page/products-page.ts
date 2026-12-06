import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';

import { apiFailureMessage, loadFailureStatus } from '../../../../core/http/api-error';
import type { AppLanguage } from '../../../../core/i18n/language';
import { LanguageService } from '../../../../core/services/language.service';
import { NetworkStatusService } from '../../../../core/services/network-status.service';
import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { Modal } from '../../../../shared/components/modal/modal';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { StateView } from '../../../../shared/components/state-view/state-view';
import { ProductsPageEditorForm } from '../../components/products-page-editor-form/products-page-editor-form';
import { ProductsPageFeatures } from '../../components/products-page-features/products-page-features';
import { ProductsPageSectors } from '../../components/products-page-sectors/products-page-sectors';
import { readLocale } from '../../models/product.model';
import {
  productsPageFeature,
  productsPageSector,
  type ProductsPageContent,
  type ProductsPageFeature,
  type ProductsPageSector,
} from '../../models/products-page.model';
import { ProductsPageService } from '../../services/products-page.service';

type EditorKind = 'feature' | 'sector';

@Component({
  selector: 'app-products-page-manage',
  imports: [
    ConfirmDialog,
    Modal,
    PageHeader,
    StateView,
    ProductsPageFeatures,
    ProductsPageSectors,
    ProductsPageEditorForm,
  ],
  templateUrl: './products-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductsPageManage {
  private readonly api = inject(ProductsPageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly messages = inject(MessageService);
  private readonly confirm = viewChild.required(ConfirmDialog);
  readonly lang = inject(LanguageService);
  private readonly network = inject(NetworkStatusService);
  private loadSeq = 0;
  private featuresToggleSeq = 0;
  private sectorsToggleSeq = 0;
  readonly status = signal<'loading' | 'ready' | 'error' | 'offline'>('loading');
  readonly content = signal<ProductsPageContent | null>(null);
  readonly editorOpen = signal(false);
  readonly editorKind = signal<EditorKind>('feature');
  readonly editorMode = signal<'create' | 'edit'>('create');
  protected readonly editorTitle = computed(() => {
    const edit = this.editorMode() === 'edit';
    if (this.editorKind() === 'feature') {
      return this.lang.t(edit ? 'product.page.editFeature' : 'product.page.addFeature');
    }
    return this.lang.t(edit ? 'product.page.editSector' : 'product.page.addSector');
  });
  readonly locale = signal<AppLanguage>(this.lang.language());
  readonly draftFeature = signal<ProductsPageFeature>(productsPageFeature());
  readonly draftSector = signal<ProductsPageSector>(productsPageSector());
  readonly saving = signal(false);

  constructor() {
    effect(() => {
      untracked(() => this.load());
    });
  }

  protected text(value: { ar: string; en: string }): string {
    return readLocale(value, this.locale());
  }

  protected openFeature(feature?: ProductsPageFeature): void {
    this.editorKind.set('feature');
    this.editorMode.set(feature ? 'edit' : 'create');
    this.locale.set(this.lang.language());
    this.draftFeature.set(feature ? structuredClone(feature) : productsPageFeature());
    this.editorOpen.set(true);
  }

  protected openSector(sector?: ProductsPageSector): void {
    this.editorKind.set('sector');
    this.editorMode.set(sector ? 'edit' : 'create');
    this.locale.set(this.lang.language());
    this.draftSector.set(sector ? structuredClone(sector) : productsPageSector());
    this.editorOpen.set(true);
  }

  protected saveLabel(): string {
    if (this.editorKind() === 'feature' && this.editorMode() === 'create') {
      return this.lang.t('product.page.addFeatureAction');
    }
    if (this.editorKind() === 'sector' && this.editorMode() === 'create') {
      return this.lang.t('product.page.addSectorAction');
    }
    return this.lang.t('common.saveChanges');
  }

  protected saveEditor(): void {
    if (this.editorKind() === 'feature') {
      this.saveFeature();
      return;
    }
    this.saveSector();
  }

  protected async removeFeature(feature: ProductsPageFeature): Promise<void> {
    const accepted = await this.confirm().ask({
      title: this.lang.t('product.page.deleteFeatureTitle'),
      message: this.lang.t('product.page.deleteFeatureMessage'),
      confirmLabel: this.lang.t('about.delete'),
      cancelLabel: this.lang.t('common.cancel'),
      danger: true,
    });
    if (!accepted) {
      return;
    }
    this.api
      .removeFeature(feature.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        // The list only changes after the API accepted the delete, so a failure needs no rollback.
        next: () => {
          this.content.update((current) =>
            current
              ? { ...current, features: current.features.filter((item) => item.id !== feature.id) }
              : current,
          );
          this.messages.add({
            severity: 'success',
            summary: this.lang.t('product.page.featureDeleted'),
          });
        },
        error: (error: unknown) => this.notifySaveFailure(error),
      });
  }

  protected async removeSector(sector: ProductsPageSector): Promise<void> {
    const accepted = await this.confirm().ask({
      title: this.lang.t('product.page.deleteSectorTitle'),
      message: this.lang.t('product.page.deleteSectorMessage'),
      confirmLabel: this.lang.t('about.delete'),
      cancelLabel: this.lang.t('common.cancel'),
      danger: true,
    });
    if (!accepted) {
      return;
    }
    this.api
      .removeSector(sector.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        // The list only changes after the API accepted the delete, so a failure needs no rollback.
        next: () => {
          this.content.update((current) =>
            current
              ? { ...current, sectors: current.sectors.filter((item) => item.id !== sector.id) }
              : current,
          );
          this.messages.add({
            severity: 'success',
            summary: this.lang.t('product.page.sectorDeleted'),
          });
        },
        error: (error: unknown) => this.notifySaveFailure(error),
      });
  }

  protected toggleFeatures(enabled: boolean): void {
    const seq = ++this.featuresToggleSeq;
    this.content.update((current) =>
      current ? { ...current, featuresEnabled: enabled } : current,
    );
    this.api
      .toggleFeatures(enabled)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          if (seq !== this.featuresToggleSeq) {
            return;
          }
          this.content.set(page);
        },
        error: (error: unknown) => {
          if (seq !== this.featuresToggleSeq) {
            return;
          }
          this.content.update((current) =>
            current ? { ...current, featuresEnabled: !enabled } : current,
          );
          this.notifySaveFailure(error);
        },
      });
  }

  protected toggleSectors(enabled: boolean): void {
    const seq = ++this.sectorsToggleSeq;
    this.content.update((current) => (current ? { ...current, sectorsEnabled: enabled } : current));
    this.api
      .toggleSectors(enabled)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          if (seq !== this.sectorsToggleSeq) {
            return;
          }
          this.content.set(page);
        },
        error: (error: unknown) => {
          if (seq !== this.sectorsToggleSeq) {
            return;
          }
          this.content.update((current) =>
            current ? { ...current, sectorsEnabled: !enabled } : current,
          );
          this.notifySaveFailure(error);
        },
      });
  }

  private saveFeature(): void {
    const draft = this.draftFeature();
    if (!readLocale(draft.title, this.locale()).trim()) {
      return;
    }
    this.saving.set(true);
    this.api
      .saveFeature(draft)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (saved) => {
          this.content.update((current) => {
            if (!current) {
              return current;
            }
            const exists = current.features.some((item) => item.id === saved.id);
            return {
              ...current,
              features: exists
                ? current.features.map((item) => (item.id === saved.id ? saved : item))
                : [...current.features, saved],
            };
          });
          this.editorOpen.set(false);
          this.saving.set(false);
          this.messages.add({
            severity: 'success',
            summary: this.lang.t('product.page.featureSaved'),
          });
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.notifySaveFailure(error);
        },
      });
  }

  private saveSector(): void {
    const draft = this.draftSector();
    if (!draft.image.ar.imageUrl) {
      return;
    }
    this.saving.set(true);
    this.api
      .saveSector(draft)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (saved) => {
          this.content.update((current) => {
            if (!current) {
              return current;
            }
            const exists = current.sectors.some((item) => item.id === saved.id);
            return {
              ...current,
              sectors: exists
                ? current.sectors.map((item) => (item.id === saved.id ? saved : item))
                : [...current.sectors, saved],
            };
          });
          this.editorOpen.set(false);
          this.saving.set(false);
          this.messages.add({
            severity: 'success',
            summary: this.lang.t('product.page.sectorSaved'),
          });
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.notifySaveFailure(error);
        },
      });
  }

  private notifySaveFailure(error: unknown): void {
    this.messages.add({
      severity: 'error',
      summary: apiFailureMessage(error, this.lang.t('common.error')),
    });
  }

  protected retry(): void {
    this.load();
  }

  private load(): void {
    const seq = ++this.loadSeq;
    this.status.set('loading');
    this.api
      .get()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (content) => {
          if (seq !== this.loadSeq) {
            return;
          }
          this.content.set(content);
          this.status.set('ready');
        },
        error: (error: unknown) => {
          if (seq !== this.loadSeq) {
            return;
          }
          this.status.set(loadFailureStatus(error, this.network.online()));
        },
      });
  }
}
