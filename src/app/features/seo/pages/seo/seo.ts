import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';

import { AuthService } from '../../../../core/auth/auth.service';
import { apiFailureMessage, loadFailureStatus } from '../../../../core/http/api-error';
import { NetworkStatusService } from '../../../../core/services/network-status.service';
import { LanguageService } from '../../../../core/services/language.service';
import { AppButton } from '../../../../shared/components/app-button/app-button';
import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { PageTabs } from '../../../../shared/components/page-tabs/page-tabs';
import { StateView } from '../../../../shared/components/state-view/state-view';
import { HasPermissionDirective } from '../../../../shared/directives/has-permission.directive';
import { MetaCard } from '../../components/meta-card/meta-card';
import { ThumbnailCard } from '../../components/thumbnail-card/thumbnail-card';
import { SEO_PAGES, type SeoTabId } from '../../models/seo.model';
import { SeoService } from '../../services/seo.service';

type LoadState = 'loading' | 'ready' | 'error' | 'offline';

@Component({
  selector: 'app-seo-page',
  imports: [
    PageHeader,
    AppButton,
    PageTabs,
    ThumbnailCard,
    MetaCard,
    HasPermissionDirective,
    StateView,
    ConfirmDialog,
  ],
  templateUrl: './seo.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SeoPage {
  readonly pages = SEO_PAGES;
  readonly lang = inject(LanguageService);
  private readonly seo = inject(SeoService);
  private readonly auth = inject(AuthService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly network = inject(NetworkStatusService);
  private readonly confirm = viewChild.required(ConfirmDialog);

  readonly active = signal<SeoTabId>(SEO_PAGES[0].id);
  readonly loadState = signal<LoadState>('loading');
  readonly saving = signal(false);

  readonly loading = computed(() => this.loadState() === 'loading');
  readonly loadFailed = computed(
    () => this.loadState() === 'error' || this.loadState() === 'offline',
  );

  readonly title = computed(() => {
    const page = this.pages.find((item) => item.id === this.active());
    const base = this.lang.t('seo.title');
    return !page || page.id === 'seo' ? base : `${base} ${this.lang.t(page.labelKey)}`;
  });
  readonly dirty = computed(() => {
    this.seo.revision();
    return this.seo.dirty(this.active());
  });
  /** Any SEO page with unsaved edits, not only the tab on screen. */
  private readonly anyDirty = computed(() => {
    this.seo.revision();
    return this.pages.some((page) => this.seo.dirty(page.id));
  });
  readonly canUpdate = computed(() => {
    const session = this.auth.session();
    return !!session?.profileLoaded && this.auth.hasPermission('seo.update');
  });

  constructor() {
    this.reload();
  }

  select(value: string | number | undefined): void {
    if (typeof value === 'string' && this.pages.some((page) => page.id === value)) {
      this.active.set(value as SeoTabId);
    }
  }

  reload(): void {
    this.loadState.set('loading');
    this.seo
      .loadAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.loadState.set('ready'),
        error: (error: unknown) => {
          this.loadState.set(loadFailureStatus(error, this.network.online()));
          if (this.loadState() === 'error') {
            this.messages.add({
              severity: 'error',
              summary: apiFailureMessage(error, this.lang.t('common.error')),
            });
          }
        },
      });
  }

  save(): void {
    if (this.saving() || !this.canUpdate()) {
      return;
    }
    this.saving.set(true);
    this.seo
      .save(this.active())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.messages.add({ severity: 'success', summary: this.lang.t('seo.save') });
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.messages.add({
            severity: 'error',
            summary: apiFailureMessage(error, this.lang.t('common.error')),
          });
        },
      });
  }

  revert(): void {
    this.seo.revert(this.active());
  }

  /** Route guard hook: asks before unsaved changes are dropped. */
  async canLeave(): Promise<boolean> {
    if (!this.anyDirty()) {
      return true;
    }
    return this.confirm().ask({
      title: this.lang.t('seo.leaveTitle'),
      message: this.lang.t('seo.leaveMessage'),
      confirmLabel: this.lang.t('seo.leaveConfirm'),
      cancelLabel: this.lang.t('common.cancel'),
      danger: true,
    });
  }
}
