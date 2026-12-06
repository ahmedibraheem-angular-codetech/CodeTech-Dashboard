import { revealInvalid } from '../../../../shared/utils/bilingual-errors';
import { emptyMediaDraft, pickMedia } from '../../../../core/media/localized-media';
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
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { EMPTY, catchError, debounceTime, map, switchMap } from 'rxjs';
import { Checkbox } from 'primeng/checkbox';
import { DatePicker } from 'primeng/datepicker';
import { Tooltip } from 'primeng/tooltip';
import { Popover } from 'primeng/popover';

import type { AppLanguage } from '../../../../core/i18n/language';
import { AuthService } from '../../../../core/auth/auth.service';
import { apiFailureMessage, loadFailureStatus } from '../../../../core/http/api-error';
import { NetworkStatusService } from '../../../../core/services/network-status.service';
import { LanguageService } from '../../../../core/services/language.service';
import { AppButton } from '../../../../shared/components/app-button/app-button';
import { AppPaginator } from '../../../../shared/components/app-paginator/app-paginator';
import type { AppPaginatorState } from '../../../../shared/components/app-paginator/app-paginator';
import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { Modal } from '../../../../shared/components/modal/modal';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { ReviewCard } from '../../../../shared/components/review-card/review-card';
import { StateView } from '../../../../shared/components/state-view/state-view';
import { HasPermissionDirective } from '../../../../shared/directives/has-permission.directive';
import { formatIsoDate } from '../../../../shared/utils/date';
import {
  REVIEW_AVATAR_PLACEHOLDER,
  type Review,
  type ReviewContentDraft,
  type ReviewMediaDraft,
  type ReviewStatusFilter,
} from '../../models/review.model';
import { ReviewsService } from '../../services/reviews.service';
import {
  ReviewEditorForm,
  type ReviewEditorMode,
} from './components/review-editor-form/review-editor-form';

interface FilterOption {
  value: ReviewStatusFilter;
  label: string;
}

type EditorMode = ReviewEditorMode | null;
type LoadState = 'loading' | 'ready' | 'error' | 'offline';

@Component({
  selector: 'app-reviews-board',
  imports: [
    FormsModule,
    PageHeader,
    AppButton,
    ReviewCard,
    StateView,
    ConfirmDialog,
    AppPaginator,
    Modal,
    Popover,
    Checkbox,
    DatePicker,
    Tooltip,
    ReviewEditorForm,
    HasPermissionDirective,
  ],
  templateUrl: './reviews-board.html',
  styleUrl: './reviews-board.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewsBoard {
  private readonly api = inject(ReviewsService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly network = inject(NetworkStatusService);
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly confirm = viewChild.required(ConfirmDialog);
  private readonly editorForm = viewChild(ReviewEditorForm);
  readonly lang = inject(LanguageService);

  private readonly source = signal<Review[]>([]);
  readonly statusFilter = signal<ReviewStatusFilter>('all');
  readonly searchTerm = signal('');
  readonly searchOpen = signal(false);
  readonly dateFilter = signal<string | null>(null);
  readonly first = signal(0);
  readonly pageSize = signal(10);
  readonly total = signal(0);
  private readonly reloadTick = signal(0);

  private readonly listQuery = computed(() => {
    this.reloadTick();
    return {
      page: Math.floor(this.first() / this.pageSize()) + 1,
      perPage: this.pageSize(),
      status: this.statusFilter(),
      search: this.searchTerm().trim().toLowerCase(),
      date: this.dateFilter(),
    };
  });
  readonly filterOpen = signal(false);
  readonly loadState = signal<LoadState>('loading');
  readonly saving = signal(false);
  readonly exporting = signal(false);
  readonly editor = signal<EditorMode>(null);
  protected readonly editorPhoto = signal<Review['photo'] | null>(null);
  protected readonly editorVideo = signal<Review['video'] | null>(null);
  readonly selected = signal<Review | null>(null);

  readonly form = this.fb.nonNullable.group({
    nameAr: ['', Validators.required],
    nameEn: ['', Validators.required],
    roleAr: ['', Validators.required],
    roleEn: ['', Validators.required],
    quoteAr: ['', Validators.required],
    quoteEn: ['', Validators.required],
    rating: this.fb.nonNullable.control(5, [
      Validators.required,
      Validators.min(1),
      Validators.max(5),
    ]),
    published: this.fb.nonNullable.control(false),
  });

  constructor() {
    effect(() => {
      this.statusFilter();
      this.searchTerm();
      this.dateFilter();
      untracked(() => {
        if (this.first() !== 0) {
          this.first.set(0);
        }
      });
    });

    toObservable(this.listQuery)
      .pipe(
        debounceTime(150),
        switchMap((query) =>
          this.fetchPage(query)
            .pipe(
              catchError((error: unknown) => {
                this.failLoad(error);
                return EMPTY;
              }),
            ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((page) => {
        this.source.set(page.items);
        this.total.set(page.total);
        this.loadState.set('ready');
      });

    this.reload();
  }

  readonly loading = computed(() => this.loadState() === 'loading');
  readonly loadFailed = computed(
    () => this.loadState() === 'error' || this.loadState() === 'offline',
  );

  readonly filterOptions = computed<FilterOption[]>(() => [
    { value: 'all', label: this.lang.t('review.filterAll') },
    { value: 'published', label: this.lang.t('review.filterPublished') },
    { value: 'unpublished', label: this.lang.t('review.filterUnpublished') },
  ]);

  readonly filterLabel = computed(() => {
    const current = this.statusFilter();
    return this.filterOptions().find((option) => option.value === current)?.label ?? '';
  });

  /** The current page as the API returned it, already status-filtered. */
  readonly visible = computed(() => this.source());

  readonly countLabel = computed(() =>
    this.lang.t('review.count').replace('{count}', String(this.total())),
  );

  /** True when the user narrowed the list beyond the default unfiltered board. */
  readonly filtersActive = computed(
    () =>
      this.statusFilter() !== 'all' ||
      this.searchTerm().trim() !== '' ||
      this.dateFilter() !== null,
  );

  readonly emptyMessage = computed(() =>
    this.lang.t(this.filtersActive() ? 'review.emptyFiltered' : 'review.empty'),
  );

  protected page(event: AppPaginatorState): void {
    const rows = event.rows ?? this.pageSize();
    if (rows !== this.pageSize()) {
      this.pageSize.set(rows);
      this.first.set(0);
      return;
    }
    this.first.set(event.first ?? 0);
  }

  readonly editorLocale = signal<AppLanguage>(this.lang.language());

  readonly editorTitle = computed(() =>
    this.editor() === 'edit' ? this.lang.t('review.editTitle') : this.lang.t('review.createTitle'),
  );

  readonly editorSaveLabel = computed(() =>
    this.editor() === 'edit' ? this.lang.t('common.saveChanges') : this.lang.t('review.addSubmit'),
  );

  readonly editorSaveIcon = computed(() =>
    this.editor() === 'edit' ? 'pi pi-save' : 'pi pi-plus',
  );

  readonly editorMode = computed<ReviewEditorMode>(() => this.editor() ?? 'create');

  readonly canUpdate = computed(() => {
    const session = this.auth.session();
    return !!session?.profileLoaded && this.auth.hasPermission('testimonials.update');
  });
  readonly canDelete = computed(() => {
    const session = this.auth.session();
    return !!session?.profileLoaded && this.auth.hasPermission('testimonials.delete');
  });

  protected text(review: Review): Review['texts'][keyof Review['texts']] {
    return review.texts[this.lang.language()];
  }

  protected avatarUrl(review: Review): string {
    return pickMedia(review.photo, this.lang.language())?.url || REVIEW_AVATAR_PLACEHOLDER;
  }

  protected mediaUrl(review: Review): string {
    return pickMedia(review.photo, this.lang.language())?.url || '';
  }

  protected mediaKind(review: Review): 'video' | 'image' {
    return pickMedia(review.video, this.lang.language()) ? 'video' : 'image';
  }

  protected displayDate(iso: string): string {
    const day = iso.includes('T') ? iso.slice(0, 10) : iso;
    return formatIsoDate(day, this.lang.language());
  }

  protected displayTime(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
      return '';
    }
    const time = date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    if (this.lang.language() !== 'ar') {
      return time;
    }
    return time.replace(/\bPM\b/i, 'م').replace(/\bAM\b/i, 'ص');
  }

  protected statusOf(review: Review): 'published' | 'unpublished' {
    return review.published ? 'published' : 'unpublished';
  }

  /**
   * Without a search term or date this is the plain server page. With one,
   * every review for the chosen status is loaded and filtered here, then paged.
   */
  private fetchPage(query: {
    page: number;
    perPage: number;
    status: ReviewStatusFilter;
    search: string;
    date: string | null;
  }) {
    if (!query.search && !query.date) {
      return this.api.page({ page: query.page, perPage: query.perPage, status: query.status });
    }
    return this.api.list().pipe(
      map((all) => {
        const matches = all.filter((review) => {
          if (query.status === 'published' && !review.published) {
            return false;
          }
          if (query.status === 'unpublished' && review.published) {
            return false;
          }
          if (query.date && !review.createdAt.startsWith(query.date)) {
            return false;
          }
          if (!query.search) {
            return true;
          }
          const hay = [
            review.externalId,
            review.texts.ar.name,
            review.texts.ar.role,
            review.texts.ar.quote,
            review.texts.en.name,
            review.texts.en.role,
            review.texts.en.quote,
          ]
            .join(' ')
            .toLowerCase();
          return hay.includes(query.search);
        });
        const start = (query.page - 1) * query.perPage;
        return { items: matches.slice(start, start + query.perPage), total: matches.length };
      }),
    );
  }

  protected setDateFilter(value: string | Date | null): void {
    if (!value) {
      this.dateFilter.set(null);
      return;
    }
    if (value instanceof Date) {
      const y = value.getFullYear();
      const m = `${value.getMonth() + 1}`.padStart(2, '0');
      const d = `${value.getDate()}`.padStart(2, '0');
      this.dateFilter.set(`${y}-${m}-${d}`);
      return;
    }
    this.dateFilter.set(value.slice(0, 10) || null);
  }

  protected toggleSearch(): void {
    this.searchOpen.update((open) => !open);
    if (!this.searchOpen()) {
      this.searchTerm.set('');
    }
  }

  protected isFilterChecked(value: ReviewStatusFilter): boolean {
    return this.statusFilter() === value;
  }

  protected setFilter(value: ReviewStatusFilter, checked: boolean): void {
    if (checked) {
      this.statusFilter.set(value);
    }
  }

  protected reload(): void {
    this.loadState.set('loading');
    this.reloadTick.update((value) => value + 1);
  }

  private failLoad(error: unknown): void {
    if (this.source().length > 0) {
      return;
    }
    this.loadState.set(loadFailureStatus(error, this.network.online()));
    if (this.loadState() === 'error') {
      this.messages.add({
        severity: 'error',
        summary: apiFailureMessage(error, this.lang.t('common.error')),
      });
    }
  }

  protected exportRows(): void {
    if (this.exporting()) {
      return;
    }
    this.exporting.set(true);
    this.api
      .exportCsv()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          this.exporting.set(false);
          const href = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = href;
          link.download = `testimonials-${new Date().toISOString().slice(0, 10)}.csv`;
          link.click();
          URL.revokeObjectURL(href);
          this.messages.add({
            severity: 'success',
            summary: this.lang.t('review.export'),
          });
        },
        error: (error: unknown) => {
          this.exporting.set(false);
          this.messages.add({
            severity: 'error',
            summary: apiFailureMessage(error, this.lang.t('common.error')),
          });
        },
      });
  }

  protected addReview(): void {
    this.editorLocale.set(this.lang.language());
    this.selected.set(null);
    this.form.reset({
      nameAr: '',
      nameEn: '',
      roleAr: '',
      roleEn: '',
      quoteAr: '',
      quoteEn: '',
      rating: 5,
      published: false,
    });
    this.editorPhoto.set(null);
    this.editorVideo.set(null);
    this.editor.set('create');
  }

  protected editReview(review: Review): void {
    this.editorLocale.set(this.lang.language());
    this.selected.set(review);
    this.form.reset({
      nameAr: review.texts.ar.name,
      nameEn: review.texts.en.name,
      roleAr: review.texts.ar.role,
      roleEn: review.texts.en.role,
      quoteAr: review.texts.ar.quote,
      quoteEn: review.texts.en.quote,
      rating: review.rating,
      published: review.published,
    });
    this.editorPhoto.set(review.photo);
    this.editorVideo.set(review.video);
    this.editor.set('edit');
  }

  protected setEditorVisible(open: boolean): void {
    if (!open) {
      this.closeEditor();
    }
  }

  protected closeEditor(): void {
    this.editor.set(null);
    this.selected.set(null);
    this.saving.set(false);
    this.editorForm()?.resetMedia();
  }

  protected save(): void {
    if (this.form.invalid) {
      revealInvalid(this.form);
      return;
    }
    if (this.saving()) {
      return;
    }

    const value = this.form.getRawValue();
    const draft: ReviewContentDraft = {
      rating: value.rating,
      published: value.published,
      texts: {
        ar: { name: value.nameAr, role: value.roleAr, quote: value.quoteAr },
        en: { name: value.nameEn, role: value.roleEn, quote: value.quoteEn },
      },
    };
    const media: ReviewMediaDraft = this.editorForm()?.mediaDraft() ?? {
      photo: emptyMediaDraft(),
      video: emptyMediaDraft(),
    };

    this.saving.set(true);
    const mode = this.editor();
    const selected = this.selected();

    if (mode === 'edit' && selected) {
      this.api
        .update(selected.id, draft, media)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (saved) => {
            this.reload();
            this.saving.set(false);
            this.closeEditor();
            this.messages.add({ severity: 'success', summary: this.lang.t('review.saved') });
          },
          error: (error: unknown) => {
            this.saving.set(false);
            this.messages.add({
              severity: 'error',
              summary: apiFailureMessage(error, this.lang.t('common.error')),
            });
          },
        });
      return;
    }

    this.api
      .create(draft, media)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (saved) => {
          this.reload();
          this.saving.set(false);
          this.closeEditor();
          this.messages.add({ severity: 'success', summary: this.lang.t('review.created') });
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

  protected setPublished(review: Review, published: boolean): void {
    const previous = review.published;
    this.source.update((rows) =>
      rows.map((row) => (row.id === review.id ? { ...row, published } : row)),
    );
    this.api
      .setPublished(review.id, published)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.reload();
          this.messages.add({ severity: 'success', summary: this.lang.t('review.updated') });
        },
        error: (error: unknown) => {
          this.source.update((rows) =>
            rows.map((row) => (row.id === review.id ? { ...row, published: previous } : row)),
          );
          this.messages.add({
            severity: 'error',
            summary: apiFailureMessage(error, this.lang.t('common.error')),
          });
        },
      });
  }

  protected async remove(review: Review): Promise<void> {
    const accepted = await this.confirm().ask({
      title: this.lang.t('review.deleteTitle'),
      message: this.lang.t('review.deleteMessage'),
      confirmLabel: this.lang.t('review.delete'),
      cancelLabel: this.lang.t('common.cancel'),
      danger: true,
    });
    if (!accepted) {
      return;
    }
    this.api
      .remove(review.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.reload();
          this.messages.add({ severity: 'success', summary: this.lang.t('review.deleted') });
        },
        error: (error: unknown) =>
          this.messages.add({
            severity: 'error',
            summary: apiFailureMessage(error, this.lang.t('common.error')),
          }),
      });
  }
}
