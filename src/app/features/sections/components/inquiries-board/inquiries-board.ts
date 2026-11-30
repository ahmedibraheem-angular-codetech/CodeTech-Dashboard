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
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { DatePickerModule } from 'primeng/datepicker';
import { Tooltip } from 'primeng/tooltip';
import { EMPTY, catchError, debounceTime, distinctUntilChanged, switchMap } from 'rxjs';

import { loadFailureStatus } from '../../../../core/http/api-error';
import { LanguageService } from '../../../../core/services/language.service';
import { NetworkStatusService } from '../../../../core/services/network-status.service';
import {
  DataTable,
  DataTableCellTemplate,
} from '../../../../shared/components/data-table/data-table';
import { StateView } from '../../../../shared/components/state-view/state-view';
import {
  type DataTableBadgeValue,
  type DataTableColumn,
  type DataTableDateValue,
  type DataTableFilterOption,
  type DataTableIconValue,
} from '../../../../shared/components/data-table/data-table.model';
import { AppPaginator } from '../../../../shared/components/app-paginator/app-paginator';
import type { AppPaginatorState } from '../../../../shared/components/app-paginator/app-paginator';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { SectionEmpty } from '../../../../shared/components/section-empty/section-empty';
import { StatisticsCards } from '../../../../shared/components/statistics-cards/statistics-cards';
import { type StatisticsCard } from '../../../../shared/components/statistics-cards/statistics-card.model';
import {
  type Inquiry,
  type InquiryInbox,
  type InquiryStats,
  type InquiryStatus,
} from '../../models/inquiry.model';
import type { ContactInboxApi } from '../../services/contact-inbox.api';
import { InquiriesService } from '../../services/inquiries.service';
import { ProjectRequestsService } from '../../services/project-requests.service';

interface InquiryRow {
  id: string;
  reference: string;
  name: DataTableIconValue;
  org: DataTableIconValue;
  phone: string;
  product: string;
  products: string[];
  status: DataTableBadgeValue & { value: InquiryStatus };
  when: DataTableDateValue;
}

const PRODUCT_SEPARATOR = '، ';

/** Stable identity of one list request, so an identical repeat is never sent twice. */
function listQueryKey(query: {
  page: number;
  perPage: number;
  search: string;
  statuses: readonly string[];
  from?: string;
  to?: string;
}): string {
  return [
    query.page,
    query.perPage,
    query.search,
    query.statuses.join(','),
    query.from ?? '',
    query.to ?? '',
  ].join('|');
}

@Component({
  selector: 'app-inquiries-board',
  imports: [
    DatePickerModule,
    FormsModule,
    PageHeader,
    SectionEmpty,
    StateView,
    StatisticsCards,
    DataTable,
    DataTableCellTemplate,
    AppPaginator,
    Tooltip,
  ],
  templateUrl: './inquiries-board.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InquiriesBoard {
  private readonly inquiriesApi = inject(InquiriesService);
  private readonly projectRequestsApi = inject(ProjectRequestsService);
  private readonly messages = inject(MessageService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly network = inject(NetworkStatusService);
  readonly lang = inject(LanguageService);

  readonly pageTitle = input('', {
    transform: (value: string | undefined) => value ?? '',
  });

  readonly pageTitleKey = input('', {
    transform: (value: string | undefined) => value ?? '',
  });

  readonly detailPath = input('/contact/inquiries', {
    transform: (value: string | undefined) => value ?? '/contact/inquiries',
  });

  readonly inbox = input<InquiryInbox>('inquiries');

  readonly heading = computed(() => {
    this.lang.language();
    const custom = this.pageTitle().trim();
    if (custom) {
      return custom;
    }
    const key = this.pageTitleKey().trim();
    if (key) {
      return this.lang.t(key);
    }
    return this.lang.t('nav.inquiries');
  });

  readonly query = signal('');
  readonly selectedFilters = signal<string[]>([]);
  readonly dateFilter = signal<string | null>(null);
  private readonly source = signal<Inquiry[]>([]);
  private readonly stats = signal<InquiryStats | null>(null);
  readonly exporting = signal(false);

  readonly first = signal(0);
  readonly pageSize = signal(10);
  readonly total = signal(0);
  private readonly reloadTick = signal(0);

  /** Everything the API needs for one page of the list. */
  private readonly listQuery = computed(() => {
    this.reloadTick();
    const day = this.dateFilter();
    return {
      page: Math.floor(this.first() / this.pageSize()) + 1,
      perPage: this.pageSize(),
      search: this.query(),
      statuses: this.selectedFilters(),
      from: day ?? undefined,
      to: day ?? undefined,
    };
  });

  readonly loadState = signal<'loading' | 'ready' | 'error' | 'offline'>('loading');
  readonly isEmpty = computed(() => this.loadState() === 'ready' && this.source().length === 0);
  readonly loaded = computed(() => this.loadState() === 'ready');

  constructor() {
    effect(() => {
      this.inbox();
      untracked(() => this.reload());
    });

    effect(() => {
      this.query();
      this.selectedFilters();
      this.dateFilter();
      untracked(() => {
        if (this.first() !== 0) {
          this.first.set(0);
        }
      });
    });

    toObservable(this.listQuery)
      .pipe(
        debounceTime(200),
        // The same page must never be requested twice for one change.
        distinctUntilChanged((left, right) => listQueryKey(left) === listQueryKey(right)),
        switchMap((query) =>
          this.api()
            .page(query)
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
  }

  readonly cards = computed<StatisticsCard[]>(() => {
    const ar = this.lang.language() === 'ar';
    const caption = ar ? 'مقارنة بالأمس' : 'Compared with yesterday';
    const stats = this.stats();
    return [
      this.card(
        'total',
        ar ? 'إجمالي الطلبات' : 'Total requests',
        'pi pi-users',
        '#16a34a',
        '#dcfce7',
        caption,
        stats?.total,
      ),
      this.card(
        'fresh',
        ar ? 'طلبات جديدة' : 'New requests',
        'pi pi-inbox',
        '#3b82f6',
        '#dbeafe',
        caption,
        stats?.new,
      ),
      this.card(
        'progress',
        ar ? 'طلبات قيد المتابعة' : 'Requests in progress',
        'pi pi-headphones',
        '#f59e0b',
        '#ffedd5',
        caption,
        stats?.progress,
      ),
      this.card(
        'closed',
        ar ? 'طلبات مغلقة' : 'Closed requests',
        'pi pi-comment',
        '#e11d48',
        '#ffe4e6',
        caption,
        stats?.closed,
      ),
    ];
  });

  readonly filters = computed<DataTableFilterOption[]>(() => {
    const ar = this.lang.language() === 'ar';
    return [
      { value: 'all', label: ar ? 'كل الحالات' : 'All statuses', selectAll: true },
      { value: 'new', label: this.lang.t('inquiry.statusNew') },
      { value: 'progress', label: this.lang.t('inquiry.statusProgress') },
      { value: 'closed', label: this.lang.t('inquiry.statusClosed') },
    ];
  });

  readonly columns = computed<DataTableColumn<InquiryRow>[]>(() => {
    const ar = this.lang.language() === 'ar';
    const related =
      this.inbox() === 'project_requests'
        ? ar
          ? 'الخدمة المطلوبة'
          : 'Service'
        : ar
          ? 'المنتج'
          : 'Product';
    return [
      { key: 'reference', header: 'ID', field: 'reference', width: '140px' },
      { key: 'name', header: ar ? 'الاسم' : 'Name', field: 'name', kind: 'icon-text' },
      {
        key: 'org',
        header: ar ? 'الجهة / الشركة' : 'Organization',
        field: 'org',
        kind: 'icon-text',
      },
      {
        key: 'phone',
        header: ar ? 'رقم الهاتف' : 'Phone',
        field: 'phone',
        dir: 'ltr',
        width: '150px',
      },
      {
        key: 'product',
        header: related,
        field: 'product',
        sortable: true,
        width: '110px',
      },
      {
        key: 'status',
        header: ar ? 'الحالة' : 'Status',
        field: 'status',
        kind: 'badge',
        width: '150px',
      },
      {
        key: 'when',
        header: ar ? 'التاريخ' : 'Date',
        field: 'when',
        kind: 'datetime',
        width: '240px',
      },
    ];
  });

  readonly rows = computed(() => this.source().map((row) => this.toRow(row)));

  protected page(event: AppPaginatorState): void {
    const rows = event.rows ?? this.pageSize();
    if (rows !== this.pageSize()) {
      this.pageSize.set(rows);
      this.first.set(0);
      return;
    }
    this.first.set(event.first ?? 0);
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

  /** The active filters, without paging, so the export matches what the list shows. */
  private exportFilters() {
    const { search, statuses, from, to } = this.listQuery();
    return { search, statuses, from, to };
  }

  protected exported(): void {
    if (this.exporting()) {
      return;
    }
    this.exporting.set(true);
    this.api()
      .exportCsv(this.exportFilters())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          this.exporting.set(false);
          const href = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = href;
          const prefix = this.inbox() === 'project_requests' ? 'project-requests' : 'inquiries';
          link.download = `${prefix}-${new Date().toISOString().slice(0, 10)}.csv`;
          link.click();
          URL.revokeObjectURL(href);
          this.messages.add({
            severity: 'success',
            summary: this.lang.language() === 'ar' ? 'تم التصدير' : 'Export ready',
          });
        },
        error: () => {
          this.exporting.set(false);
          this.messages.add({ severity: 'error', summary: this.lang.t('common.error') });
        },
      });
  }

  protected open(row: InquiryRow): void {
    void this.router.navigate([this.detailPath(), row.id]);
  }

  protected reload(): void {
    if (this.source().length === 0) {
      this.loadState.set('loading');
    }
    this.reloadTick.update((value) => value + 1);
    this.api()
      .stats()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (stats) => this.stats.set(stats),
        error: (error: unknown) => {
          if (this.loadState() === 'ready') {
            return;
          }
          this.failLoad(error);
        },
      });
  }

  private failLoad(error: unknown): void {
    this.source.set([]);
    this.total.set(0);
    this.loadState.set(loadFailureStatus(error, this.network.online()));
    if (this.loadState() === 'error') {
      this.messages.add({ severity: 'error', summary: this.lang.t('common.error') });
    }
  }

  private api(): ContactInboxApi {
    return this.inbox() === 'project_requests' ? this.projectRequestsApi : this.inquiriesApi;
  }

  private toRow(row: Inquiry): InquiryRow {
    const products = row.products.length ? row.products : row.product ? [row.product] : [];
    return {
      id: row.id,
      reference: row.reference,
      name: { icon: 'pi pi-user', label: row.customer },
      org: { icon: 'pi pi-building', label: row.org },
      phone: row.phone,
      product: products.join(PRODUCT_SEPARATOR),
      products,
      status: {
        value: row.status,
        label: this.lang.t(this.statusKey(row.status)),
        tone: row.status,
      },
      when: { date: row.date, time: row.time },
    };
  }

  private statusKey(
    status: InquiryStatus,
  ): 'inquiry.statusNew' | 'inquiry.statusProgress' | 'inquiry.statusClosed' {
    if (status === 'progress') {
      return 'inquiry.statusProgress';
    }
    return status === 'closed' ? 'inquiry.statusClosed' : 'inquiry.statusNew';
  }

  private card(
    id: string,
    title: string,
    icon: string,
    iconColor: string,
    iconBackground: string,
    caption: string,
    metric?: InquiryStats[keyof InquiryStats],
  ): StatisticsCard {
    const value = metric?.value ?? 0;
    const trend = metric?.changePct;
    return {
      id,
      title,
      value: value.toLocaleString(this.lang.language() === 'ar' ? 'ar' : 'en'),
      icon,
      iconColor,
      iconBackground,
      caption: trend == null ? '' : caption,
      ...(trend == null
        ? {}
        : {
            trend,
            trendDirection: trend > 0 ? 'up' : trend < 0 ? 'down' : 'neutral',
          }),
    };
  }
}
