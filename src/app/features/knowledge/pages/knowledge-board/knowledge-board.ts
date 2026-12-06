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
import { revealInvalid } from '../../../../shared/utils/bilingual-errors';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { DatePickerModule } from 'primeng/datepicker';
import { EMPTY, catchError, debounceTime, forkJoin, of, switchMap } from 'rxjs';

import type { AppLanguage } from '../../../../core/i18n/language';
import { AuthService } from '../../../../core/auth/auth.service';
import { apiFailureMessage, loadFailureStatus } from '../../../../core/http/api-error';
import { NetworkStatusService } from '../../../../core/services/network-status.service';
import { LanguageService } from '../../../../core/services/language.service';
import { AppButton } from '../../../../shared/components/app-button/app-button';
import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { Modal } from '../../../../shared/components/modal/modal';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { PageTabs, type PageTab } from '../../../../shared/components/page-tabs/page-tabs';
import { StateView } from '../../../../shared/components/state-view/state-view';
import { CategoryForm } from '../../../../shared/components/category-form/category-form';
import { HasPermissionDirective } from '../../../../shared/directives/has-permission.directive';
import {
  ArticlesPanel,
  type ArticleStatusChange,
} from '../../components/articles-panel/articles-panel';
import { CategoriesPanel } from '../../components/categories-panel/categories-panel';
import { categoryName } from '../../utils/knowledge-format';
import { mapArticleListItem } from '../../services/knowledge.mapper';
import type { ArticleListQuery, ArticleStatus } from '../../models/knowledge.model';
import {
  CategoryInUseError,
  type Article,
  type ArticleCategory,
  type ArticleStats,
} from '../../models/knowledge.model';
import { KnowledgeActions } from '../../services/knowledge-actions.service';
import { KnowledgeService } from '../../services/knowledge.service';

type LoadState = 'loading' | 'ready' | 'error' | 'offline';
type BoardTab = 'articles' | 'categories';
type CategoryEditor = 'create' | 'edit' | null;

@Component({
  selector: 'app-knowledge-board',
  imports: [
    AppButton,
    ArticlesPanel,
    CategoriesPanel,
    ConfirmDialog,
    DatePickerModule,
    CategoryForm,
    FormsModule,
    Modal,
    PageHeader,
    PageTabs,
    StateView,
    HasPermissionDirective,
  ],
  templateUrl: './knowledge-board.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KnowledgeBoard {
  private readonly api = inject(KnowledgeService);
  private readonly actions = inject(KnowledgeActions);
  private readonly messages = inject(MessageService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly network = inject(NetworkStatusService);
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly confirm = viewChild.required(ConfirmDialog);
  readonly lang = inject(LanguageService);

  readonly state = signal<LoadState>('loading');
  readonly saving = signal(false);
  readonly tab = signal<BoardTab>('articles');
  readonly articles = signal<Article[]>([]);
  readonly stats = signal<ArticleStats | null>(null);
  readonly statsLoading = signal(false);

  readonly dateFilter = signal<string | null>(null);
  readonly articleQuery = signal('');
  readonly articleStatuses = signal<readonly string[]>([]);
  readonly articleFirst = signal(0);
  readonly articlePageSize = signal(10);
  readonly articlesTotal = signal(0);
  private readonly articleReload = signal(0);

  private readonly articleListQuery = computed<ArticleListQuery>(() => {
    this.articleReload();
    const day = this.dateFilter();
    const statuses = this.articleStatuses();
    return {
      page: Math.floor(this.articleFirst() / this.articlePageSize()) + 1,
      perPage: this.articlePageSize(),
      search: this.articleQuery(),
      status: statuses.length === 1 ? (statuses[0] as ArticleStatus) : undefined,
      from: day ?? undefined,
      to: day ?? undefined,
    };
  });
  readonly highlightedArticleId = signal(readHighlightedArticleId());
  private readonly rawCategories = signal<ArticleCategory[]>([]);
  readonly editor = signal<CategoryEditor>(null);
  readonly selectedCategory = signal<ArticleCategory | null>(null);

  readonly categoryForm = this.fb.nonNullable.group({
    nameAr: ['', Validators.required],
    nameEn: ['', Validators.required],
    published: this.fb.nonNullable.control(true),
  });

  /** Counts come from the API (`articles_count`), not from the loaded page. */
  readonly categories = computed(() => this.rawCategories());

  readonly filteredCategories = computed(() => {
    const day = this.dateFilter();
    const list = this.categories();
    if (!day) {
      return list;
    }
    return list.filter((item) => item.createdAt.slice(0, 10) === day);
  });

  readonly tabs = computed<readonly PageTab[]>(() => [
    { id: 'articles', labelKey: 'knowledge.articlesTab', icon: 'pi pi-file' },
    { id: 'categories', labelKey: 'knowledge.categoriesTab', icon: 'pi pi-th-large' },
  ]);

  readonly subtitle = computed(() => {
    this.lang.language();
    return this.lang.t(
      this.tab() === 'categories' ? 'knowledge.categoriesSubtitle' : 'knowledge.subtitle',
    );
  });

  readonly addLabel = computed(() => {
    this.lang.language();
    return this.lang.t(this.tab() === 'categories' ? 'knowledge.addCategory' : 'knowledge.add');
  });

  readonly canUpdate = computed(() => {
    const session = this.auth.session();
    return !!session?.profileLoaded && this.auth.hasPermission('knowledge_center.update');
  });
  readonly canDelete = computed(() => {
    const session = this.auth.session();
    return !!session?.profileLoaded && this.auth.hasPermission('knowledge_center.delete');
  });

  readonly editorLocale = signal<AppLanguage>(this.lang.language());

  readonly editorTitle = computed(() =>
    this.lang.t(
      this.editor() === 'edit' ? 'knowledge.editCategoryTitle' : 'knowledge.createCategoryTitle',
    ),
  );

  readonly editorSaveLabel = computed(() =>
    this.lang.t(this.editor() === 'edit' ? 'knowledge.saveCategory' : 'knowledge.addCategoryAction'),
  );

  constructor() {
    effect(() => {
      this.articleQuery();
      this.articleStatuses();
      this.dateFilter();
      untracked(() => {
        if (this.articleFirst() !== 0) {
          this.articleFirst.set(0);
        }
      });
    });

    toObservable(this.articleListQuery)
      .pipe(
        debounceTime(200),
        switchMap((query) =>
          this.api.listPage(query).pipe(
            catchError((error: unknown) => {
              this.state.set(loadFailureStatus(error, this.network.online()));
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((page) => {
        this.articles.set(page.data.map(mapArticleListItem));
        this.articlesTotal.set(page.meta?.total ?? page.data.length);
        this.state.set('ready');
      });

    this.load();
  }

  protected setArticleQuery(value: string): void {
    this.articleQuery.set(value);
  }

  protected setArticleFilters(values: readonly string[]): void {
    this.articleStatuses.set(values);
  }

  protected setArticlePage(event: { first?: number; rows?: number }): void {
    this.articlePageSize.set(event.rows ?? this.articlePageSize());
    this.articleFirst.set(event.first ?? 0);
  }

  protected setTab(value: string | number | undefined): void {
    if (value === 'articles' || value === 'categories') {
      this.tab.set(value);
    }
  }

  protected add(): void {
    if (this.tab() === 'categories') {
      this.openCreateCategory();
      return;
    }
    void this.router.navigate(['/knowledge', 'new']);
  }

  protected reload(): void {
    this.load();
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

  protected view(article: Article): void {
    void this.router.navigate(['/knowledge', article.id]);
  }

  protected openEditor(article: Article): void {
    void this.router.navigate(['/knowledge', article.id, 'edit']);
  }

  protected exported(): void {
    this.api
      .exportCsv()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          const href = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = href;
          link.download = `articles-${new Date().toISOString().slice(0, 10)}.csv`;
          link.click();
          URL.revokeObjectURL(href);
          this.messages.add({
            severity: 'success',
            summary: this.lang
              .t('knowledge.exported')
              .replace('{count}', `${this.articles().length}`),
          });
        },
        error: (error: unknown) => this.fail(error),
      });
  }

  protected async removeArticle(article: Article): Promise<void> {
    if (await this.actions.remove(article, this.confirm())) {
      this.articles.update((list) => list.filter((item) => item.id !== article.id));
    }
  }

  protected async toggleFeatured(article: Article): Promise<void> {
    const next = await this.actions.toggleFeatured(article, this.confirm());
    if (next) {
      this.replace(next);
    }
  }

  protected async changeStatus(change: ArticleStatusChange): Promise<void> {
    const next = await this.actions.changeStatus(change.article, change.status, this.confirm());
    if (next) {
      this.replace(next);
    }
  }

  protected openCreateCategory(): void {
    this.editorLocale.set(this.lang.language());
    this.selectedCategory.set(null);
    this.categoryForm.reset({ nameAr: '', nameEn: '', published: true });
    this.editor.set('create');
  }

  protected openEditCategory(category: ArticleCategory): void {
    this.editorLocale.set(this.lang.language());
    this.selectedCategory.set(category);
    this.categoryForm.reset({
      nameAr: category.nameAr,
      nameEn: category.nameEn,
      published: category.published,
    });
    this.editor.set('edit');
  }

  protected setEditorVisible(open: boolean): void {
    if (!open) {
      this.closeEditor();
    }
  }

  protected closeEditor(): void {
    this.editor.set(null);
    this.selectedCategory.set(null);
  }

  protected saveCategory(): void {
    if (this.categoryForm.invalid) {
      revealInvalid(this.categoryForm);
      return;
    }
    if (this.saving()) {
      return;
    }
    const raw = this.categoryForm.getRawValue();
    const draft = {
      nameAr: raw.nameAr.trim(),
      nameEn: raw.nameEn.trim(),
      published: raw.published,
    };
    const current = this.selectedCategory();
    const request = current
      ? this.api.updateCategory(current.id, draft)
      : this.api.createCategory(draft);
    this.saving.set(true);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.rawCategories.update((list) =>
          list.some((item) => item.id === saved.id)
            ? list.map((item) => (item.id === saved.id ? saved : item))
            : [...list, saved],
        );
        this.closeEditor();
        this.messages.add({
          severity: 'success',
          summary: this.lang.t(current ? 'knowledge.categoryUpdated' : 'knowledge.categoryCreated'),
        });
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected async removeCategory(category: ArticleCategory): Promise<void> {
    if (category.articleCount > 0) {
      this.messages.add({ severity: 'warn', summary: this.lang.t('knowledge.categoryInUse') });
      return;
    }
    const name = categoryName(category, this.lang.language());
    const accepted = await this.confirm().ask({
      title: this.lang.t('knowledge.deleteCategoryTitleNamed').replace('{name}', name),
      message: this.lang.t('knowledge.deleteCategoryMessageNamed').replace('{name}', name),
      emphasis: name,
      summaryInset: true,
      summary: [
        {
          label: name,
          value: this.lang.t(category.published ? 'knowledge.active' : 'knowledge.inactive'),
          chip: true,
        },
        { label: this.lang.t('knowledge.articleCount'), value: `${category.articleCount}` },
      ],
      confirmLabel: this.lang.t('knowledge.delete'),
      cancelLabel: this.lang.t('common.cancel'),
      danger: true,
    });
    if (!accepted) {
      return;
    }
    this.api
      .removeCategory(category.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.rawCategories.update((list) => list.filter((item) => item.id !== category.id));
          this.messages.add({
            severity: 'success',
            summary: this.lang.t('knowledge.categoryDeleted'),
          });
        },
        error: (error: unknown) => {
          if (error instanceof CategoryInUseError) {
            this.messages.add({
              severity: 'warn',
              summary: this.lang.t('knowledge.categoryInUse'),
            });
            return;
          }
          this.fail(error);
        },
      });
  }

  private replace(next: Article): void {
    this.articles.update((list) => list.map((item) => (item.id === next.id ? next : item)));
  }

  private load(): void {
    this.state.set('loading');
    this.statsLoading.set(true);
    this.articleReload.update((value) => value + 1);
    forkJoin({
      categories: this.api.listCategories(),
      stats: this.api.stats().pipe(catchError(() => of(null))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ categories, stats }) => {
          this.rawCategories.set(categories);
          this.stats.set(stats);
          this.statsLoading.set(false);
        },
        error: (error: unknown) => {
          this.statsLoading.set(false);
          this.state.set(loadFailureStatus(error, this.network.online()));
        },
      });
  }

  private fail(error?: unknown): void {
    this.saving.set(false);
    this.messages.add({
      severity: 'error',
      summary: apiFailureMessage(error, this.lang.t('common.error')),
    });
  }
}

function readHighlightedArticleId(): string {
  const state = history.state as { highlightedArticleId?: unknown } | null;
  return typeof state?.highlightedArticleId === 'string' ? state.highlightedArticleId : '';
}
