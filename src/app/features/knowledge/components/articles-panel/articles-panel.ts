import { pickMedia } from '../../../../core/media/localized-media';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Popover } from 'primeng/popover';

import { LanguageService } from '../../../../core/services/language.service';
import { AppButton } from '../../../../shared/components/app-button/app-button';
import { AppPaginator } from '../../../../shared/components/app-paginator/app-paginator';
import {
  DataTable,
  DataTableCellTemplate,
} from '../../../../shared/components/data-table/data-table';
import type {
  DataTableBadgeValue,
  DataTableColumn,
  DataTableDateValue,
  DataTableFilterOption,
} from '../../../../shared/components/data-table/data-table.model';
import { StatisticsCards } from '../../../../shared/components/statistics-cards/statistics-cards';
import type { StatisticsCard } from '../../../../shared/components/statistics-cards/statistics-card.model';
import { AppImage } from '../../../../shared/components/app-image/app-image';
import { TruncatedText } from '../../../../shared/components/truncated-text/truncated-text';
import {
  ARTICLE_STATUSES,
  type Article,
  type ArticleCategory,
  type ArticleStats,
  type ArticleStatus,
} from '../../models/knowledge.model';
import {
  articleDisplayId,
  articleExcerpt,
  articleTitle,
  categoryName,
  formatStampTime,
} from '../../utils/knowledge-format';

interface ArticleRow {
  id: string;

  displayId: string;
  article: { title: string; excerpt: string; thumbnailUrl: string; featured: boolean };
  category: string;
  reading: string;
  status: DataTableBadgeValue & { value: ArticleStatus };
  when: DataTableDateValue;
  source: Article;
}

const STATUS_TONE: Record<ArticleStatus, DataTableBadgeValue['tone']> = {
  published: 'new',
  draft: 'progress',
  unpublished: 'closed',
};

const STAT_PLACEHOLDER = '—';

interface ArticleStatDef {
  readonly id: string;
  readonly titleKey: string;
  readonly icon: string;
  readonly iconColor: string;
  readonly iconBackground: string;

  readonly metric: 'total' | 'published' | 'featured' | 'unpublished';
}

const ARTICLE_STAT_DEFS: readonly ArticleStatDef[] = [
  {
    id: 'total',
    titleKey: 'knowledge.stat.total',
    icon: 'pi pi-file',
    iconColor: '#16a34a',
    iconBackground: '#dcfce7',
    metric: 'total',
  },
  {
    id: 'published',
    titleKey: 'knowledge.stat.published',
    icon: 'pi pi-check-circle',
    iconColor: '#3b82f6',
    iconBackground: '#dbeafe',
    metric: 'published',
  },
  {
    id: 'featured',
    titleKey: 'knowledge.stat.featured',
    icon: 'pi pi-star',
    iconColor: '#f59e0b',
    iconBackground: '#ffedd5',
    metric: 'featured',
  },
  {
    id: 'unpublished',
    titleKey: 'knowledge.stat.unpublished',
    icon: 'pi pi-eye-slash',
    iconColor: '#e11d48',
    iconBackground: '#ffe4e6',
    metric: 'unpublished',
  },
];

export interface ArticleStatusChange {
  article: Article;
  status: ArticleStatus;
}

function countArticlesByStatus(articles: readonly Article[]): Record<ArticleStatus, number> {
  const counts: Record<ArticleStatus, number> = {
    published: 0,
    draft: 0,
    unpublished: 0,
  };
  for (const item of articles) {
    counts[item.status] += 1;
  }
  return counts;
}

@Component({
  selector: 'app-knowledge-articles-panel',
  imports: [
    AppImage,
    AppButton,
    AppPaginator,
    DataTable,
    DataTableCellTemplate,
    Popover,
    StatisticsCards,
    TruncatedText,
  ],
  templateUrl: './articles-panel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArticlesPanel {
  readonly lang = inject(LanguageService);
  private readonly menu = viewChild.required(Popover);

  readonly articles = input.required<readonly Article[]>();
  readonly categories = input.required<readonly ArticleCategory[]>();
  readonly stats = input<ArticleStats | null>(null);
  readonly showEdit = input(true);
  readonly showDelete = input(true);
  readonly highlightedId = input('');
  readonly totalRecords = input(0);
  readonly loading = input(false);

  readonly view = output<Article>();
  readonly edit = output<Article>();
  readonly remove = output<Article>();
  readonly toggleFeatured = output<Article>();
  readonly statusChange = output<ArticleStatusChange>();
  readonly exported = output<void>();
  readonly queryChange = output<string>();
  readonly filtersChange = output<readonly string[]>();
  readonly pageChange = output<{ first: number; rows: number }>();

  readonly query = signal('');
  readonly selectedFilters = signal<readonly string[]>([]);
  readonly first = signal(0);
  readonly pageSize = signal(10);
  readonly menuArticle = signal<Article | null>(null);

  constructor() {
    effect(() => {
      const id = this.highlightedId();
      const list = this.articles();
      if (!id) {
        return;
      }
      const index = list.findIndex((item) => item.id === id);
      if (index < 0) {
        return;
      }
      const start = Math.floor(index / this.pageSize()) * this.pageSize();
      untracked(() => {
        if (this.first() !== start) {
          this.first.set(start);
        }
      });
    });
  }

  readonly cards = computed<StatisticsCard[]>(() => {
    this.lang.language();
    const all = this.articles();
    const remote = this.stats();
    const caption = this.lang.t('knowledge.compared');
    const loading = this.loading();
    const byStatus = countArticlesByStatus(all);
    return ARTICLE_STAT_DEFS.map((def) => {
      const value =
        def.metric === 'total'
          ? (remote?.total ?? all.length)
          : def.metric === 'published'
            ? (remote?.published ?? byStatus.published)
            : def.metric === 'unpublished'
              ? (remote?.unpublished ?? byStatus.unpublished)
              : (remote?.featured ?? 0);
      const trend =
        def.metric === 'total'
          ? (remote?.totalChangePct ?? undefined)
          : def.metric === 'published'
            ? (remote?.publishedChangePct ?? undefined)
            : def.metric === 'unpublished'
              ? (remote?.unpublishedChangePct ?? undefined)
              : (remote?.featuredChangePct ?? undefined);
      return this.toStatCard(def, value, caption, trend, loading);
    });
  });

  readonly filters = computed<DataTableFilterOption[]>(() => {
    this.lang.language();
    return [
      { value: 'all', label: this.lang.t('knowledge.allStatuses'), selectAll: true },
      ...ARTICLE_STATUSES.map((status) => ({
        value: status,
        label: this.lang.t(`knowledge.status.${status}`),
      })),
    ];
  });

  readonly columns = computed<DataTableColumn<ArticleRow>[]>(() => {
    this.lang.language();
    return [
      { key: 'id', header: 'ID', field: 'displayId', width: '104px', dir: 'ltr' },
      { key: 'article', header: this.lang.t('knowledge.col.article'), width: '300px' },
      { key: 'category', header: this.lang.t('knowledge.col.category'), field: 'category' },
      { key: 'reading', header: this.lang.t('knowledge.col.reading'), width: '110px' },
      {
        key: 'status',
        header: this.lang.t('knowledge.col.status'),
        field: 'status',
        kind: 'badge',
        width: '136px',
      },
      {
        key: 'when',
        header: this.lang.t('knowledge.col.date'),
        field: 'when',
        kind: 'datetime',
        width: '210px',
      },
      {
        key: 'actions',
        header: this.lang.t('knowledge.col.actions'),
        width: '72px',
        sticky: 'end',
      },
    ];
  });

  readonly total = computed(() => this.totalRecords());

  readonly rows = computed<ArticleRow[]>(() => {
    const locale = this.lang.language();
    const categories = this.categories();
    return this.articles()
      .map((item) => ({
        id: item.id,
        displayId: articleDisplayId(item),
        article: {
          title: articleTitle(item, locale),
          excerpt: articleExcerpt(item, locale),
          thumbnailUrl: mediaPreview(pickMedia(item.thumbnail, locale)),
          featured: item.featured,
        },
        category:
          categoryName(
            categories.find((entry) => entry.id === item.categoryId),
            locale,
          ) || '—',
        reading: this.lang.t('knowledge.minutes').replace('{count}', `${item.readingMinutes}`),
        status: {
          value: item.status,
          label: this.lang.t(`knowledge.status.${item.status}`),
          tone: STATUS_TONE[item.status],
        },
        when: {
          date: item.publishedAt.slice(0, 10),
          time: formatStampTime(item.publishedAt, locale),
        },
        source: item,
      }));
  });

  readonly title = computed(() => {
    this.lang.language();
    return this.lang.t('knowledge.articlesTitle').replace('{count}', `${this.total()}`);
  });

  protected setQuery(value: string): void {
    this.query.set(value);
    this.first.set(0);
    this.queryChange.emit(value);
  }

  protected setFilters(values: readonly string[]): void {
    this.selectedFilters.set(values);
    this.first.set(0);
    this.filtersChange.emit(values);
  }

  protected page(event: { first?: number; rows?: number }): void {
    this.first.set(event.first ?? 0);
    this.pageSize.set(event.rows ?? this.pageSize());
    this.pageChange.emit({ first: this.first(), rows: this.pageSize() });
  }

  protected openRow(row: ArticleRow): void {
    this.view.emit(row.source);
  }

  protected openMenu(event: Event, row: ArticleRow): void {
    this.menuArticle.set(row.source);
    this.menu().toggle(event);
  }

  protected choose(action: 'open' | 'edit' | 'remove' | 'feature'): void {
    const article = this.menuArticle();
    this.menu().hide();
    if (!article) {
      return;
    }
    if (action === 'open') {
      this.view.emit(article);
    } else if (action === 'edit') {
      this.edit.emit(article);
    } else if (action === 'remove') {
      this.remove.emit(article);
    } else {
      this.toggleFeatured.emit(article);
    }
  }

  protected changeStatus(status: ArticleStatus): void {
    const article = this.menuArticle();
    this.menu().hide();
    if (article) {
      this.statusChange.emit({ article, status });
    }
  }

  protected otherStatuses(article: Article): ArticleStatus[] {
    return ARTICLE_STATUSES.filter((status) => status !== article.status);
  }

  protected statusActionKey(status: ArticleStatus): string {
    if (status === 'published') {
      return 'knowledge.publish';
    }
    return status === 'draft' ? 'knowledge.moveToDraft' : 'knowledge.unpublish';
  }

  private toStatCard(
    def: ArticleStatDef,
    value: number,
    caption: string,
    trend?: number | null,
    loading = false,
  ): StatisticsCard {
    return {
      id: def.id,
      title: this.lang.t(def.titleKey),
      value: loading ? STAT_PLACEHOLDER : value.toLocaleString('en-US'),
      icon: def.icon,
      iconColor: def.iconColor,
      iconBackground: def.iconBackground,
      trend: loading ? undefined : (trend ?? undefined),
      caption: loading || trend == null ? '' : caption,
    };
  }
}

function mediaPreview(file: { url: string; previewUrl?: string } | null): string {
  return file?.previewUrl || file?.url || '';
}
