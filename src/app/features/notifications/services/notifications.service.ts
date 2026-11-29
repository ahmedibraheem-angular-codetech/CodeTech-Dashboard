import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import {
  type Observable,
  type Subscription,
  catchError,
  exhaustMap,
  filter,
  fromEvent,
  map,
  merge,
  of,
  tap,
  timer,
} from 'rxjs';

import { AuthService } from '../../../core/auth/auth.service';
import { API_BASE_URL, apiUrl } from '../../../core/config/api';
import type { ApiEnvelope } from '../../../core/http/api.model';
import { loadFailureStatus, statusOf } from '../../../core/http/api-error';
import { LanguageService } from '../../../core/services/language.service';
import { NetworkStatusService } from '../../../core/services/network-status.service';
import type {
  NotificationDto,
  NotificationListDto,
  UnreadCountDto,
} from '../models/notification.api';
import type {
  NotificationActionError,
  NotificationItem,
  NotificationsPage,
  NotificationsStatus,
} from '../models/notification.model';
import { mapNotification, mapNotificationList, mapUnreadCount } from './notification.mapper';

const PATH = 'admin/notifications';
export const NOTIFICATIONS_PAGE_SIZE = 10;
export const NOTIFICATIONS_POLL_MS = 60_000;

/** The signed-in user's notifications: the bell's badge, the dropdown list and its actions. */
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);
  private readonly auth = inject(AuthService);
  private readonly lang = inject(LanguageService);
  private readonly network = inject(NetworkStatusService);

  readonly items = signal<NotificationItem[]>([]);
  readonly unreadCount = signal(0);
  readonly status = signal<NotificationsStatus>('idle');
  readonly loadingMore = signal(false);
  readonly loadMoreFailed = signal(false);
  readonly markingAll = signal(false);
  readonly actionError = signal<NotificationActionError | null>(null);

  private readonly page = signal(1);
  private readonly lastPage = signal(1);
  readonly hasMore = computed(() => this.page() < this.lastPage());

  /** Nothing at 0, the number up to 9, then «9+». */
  readonly badge = computed(() => {
    const count = this.unreadCount();
    if (count <= 0) {
      return '';
    }
    return count > 9 ? '9+' : String(count);
  });

  private polling: Subscription | null = null;
  private listing: Subscription | null = null;
  private paging: Subscription | null = null;

  constructor() {
    // The badge lives and dies with the session: poll while a token exists, wipe on logout/401.
    effect(() => {
      const token = this.auth.token();
      untracked(() => {
        if (token) {
          this.startPolling();
        } else {
          this.reset();
        }
      });
    });
    // Titles and lines come ready in the request language, so a language switch needs a reload.
    effect(() => {
      this.lang.language();
      untracked(() => {
        if (this.status() === 'ready') {
          this.load();
        }
      });
    });
  }

  /** Opening the dropdown: first page, newest first. Keeps the current rows while refreshing. */
  load(): void {
    this.listing?.unsubscribe();
    this.paging?.unsubscribe();
    this.loadingMore.set(false);
    this.loadMoreFailed.set(false);
    if (this.items().length === 0 || this.status() !== 'ready') {
      this.status.set('loading');
    }
    this.listing = this.fetchPage(1).subscribe({
      next: (result) => {
        this.items.set(result.items);
        this.applyPaging(result);
        this.status.set('ready');
      },
      error: (error: unknown) => {
        if (this.items().length === 0) {
          this.status.set(loadFailureStatus(error, this.network.online()));
        } else {
          this.status.set('ready');
        }
      },
    });
  }

  /** «Show more»: the next page, appended without repeating rows already shown. */
  loadMore(): void {
    if (!this.hasMore() || this.loadingMore() || this.status() !== 'ready') {
      return;
    }
    this.loadingMore.set(true);
    this.loadMoreFailed.set(false);
    this.paging = this.fetchPage(this.page() + 1).subscribe({
      next: (result) => {
        this.items.update((current) => {
          const known = new Set(current.map((item) => item.id));
          return [...current, ...result.items.filter((item) => !known.has(item.id))];
        });
        this.applyPaging(result);
        this.loadingMore.set(false);
      },
      error: () => {
        this.loadingMore.set(false);
        this.loadMoreFailed.set(true);
      },
    });
  }

  /** The row is marked and the badge lowered at once; the server answer only confirms it. */
  markRead(id: string): void {
    const current = this.items().find((item) => item.id === id);
    if (!current || current.read) {
      return;
    }
    this.actionError.set(null);
    this.replace(id, () => ({ ...current, read: true }));
    this.unreadCount.update((count) => Math.max(0, count - 1));
    this.http
      .patch<ApiEnvelope<NotificationDto>>(this.url(`${encodeURIComponent(id)}/read`), {})
      .subscribe({
        next: (envelope) => {
          const saved = mapNotification(envelope?.data);
          if (saved) {
            this.replace(id, () => saved);
          }
          this.syncCount();
        },
        error: (error: unknown) => {
          if (statusOf(error) === 404) {
            this.drop(id);
          } else {
            this.replace(id, () => current);
            this.actionError.set('read');
          }
          this.syncCount();
        },
      });
  }

  markAllRead(): void {
    if (this.markingAll()) {
      return;
    }
    this.markingAll.set(true);
    this.actionError.set(null);
    this.http.post<ApiEnvelope<UnreadCountDto>>(this.url('read-all'), {}).subscribe({
      next: (envelope) => {
        this.items.update((rows) => rows.map((row) => (row.read ? row : { ...row, read: true })));
        this.unreadCount.set(mapUnreadCount(envelope) ?? 0);
        this.markingAll.set(false);
      },
      error: () => {
        this.markingAll.set(false);
        this.actionError.set('readAll');
      },
    });
  }

  /**
   * Removes one row for good. Pages already loaded keep their size, so a row removed while more
   * pages exist can leave the next page one row short until the dropdown is opened again.
   */
  remove(id: string): void {
    const current = this.items().find((item) => item.id === id);
    if (!current) {
      return;
    }
    this.actionError.set(null);
    this.http.delete(this.url(encodeURIComponent(id)), { responseType: 'text' }).subscribe({
      next: () => this.afterRemove(current),
      error: (error: unknown) => {
        if (statusOf(error) === 404) {
          this.afterRemove(current);
        } else {
          this.actionError.set('delete');
        }
      },
    });
  }

  /** The badge number on its own; cheap enough to ask after every change. */
  refreshCount(): Observable<void> {
    return this.http.get<ApiEnvelope<UnreadCountDto>>(this.url('unread-count')).pipe(
      tap((envelope) => {
        const count = mapUnreadCount(envelope);
        if (count !== null) {
          this.unreadCount.set(count);
        }
      }),
      map(() => undefined),
      catchError((error: unknown) => {
        if (statusOf(error) === 401) {
          this.stopPolling();
        }
        return of(undefined);
      }),
    );
  }

  private afterRemove(removed: NotificationItem): void {
    this.drop(removed.id);
    if (!removed.read) {
      this.unreadCount.update((count) => Math.max(0, count - 1));
    }
    this.syncCount();
  }

  private startPolling(): void {
    this.stopPolling();
    const visible = (): boolean => document.visibilityState === 'visible';
    // Now and every 60 s while the tab is visible; a hidden tab pauses and asks once on return.
    this.polling = merge(
      timer(0, NOTIFICATIONS_POLL_MS).pipe(filter(visible)),
      fromEvent(document, 'visibilitychange').pipe(filter(visible)),
    )
      .pipe(exhaustMap(() => this.refreshCount()))
      .subscribe();
  }

  private stopPolling(): void {
    this.polling?.unsubscribe();
    this.polling = null;
  }

  private reset(): void {
    this.stopPolling();
    this.listing?.unsubscribe();
    this.paging?.unsubscribe();
    this.items.set([]);
    this.unreadCount.set(0);
    this.status.set('idle');
    this.loadingMore.set(false);
    this.loadMoreFailed.set(false);
    this.markingAll.set(false);
    this.actionError.set(null);
    this.page.set(1);
    this.lastPage.set(1);
  }

  private fetchPage(page: number): Observable<NotificationsPage> {
    const params = new HttpParams()
      .set('per_page', String(NOTIFICATIONS_PAGE_SIZE))
      .set('page', String(page));
    return this.http
      .get<NotificationListDto>(this.url(''), { params })
      .pipe(map((envelope) => mapNotificationList(envelope)));
  }

  private applyPaging(result: NotificationsPage): void {
    this.page.set(result.currentPage);
    this.lastPage.set(result.lastPage);
    if (result.unreadCount !== null) {
      this.unreadCount.set(result.unreadCount);
    }
  }

  private syncCount(): void {
    this.refreshCount().subscribe();
  }

  private replace(id: string, change: (item: NotificationItem) => NotificationItem): void {
    this.items.update((rows) => rows.map((row) => (row.id === id ? change(row) : row)));
  }

  private drop(id: string): void {
    this.items.update((rows) => rows.filter((row) => row.id !== id));
  }

  private url(path: string): string {
    return apiUrl(this.base, path ? `${PATH}/${path}` : PATH);
  }
}
