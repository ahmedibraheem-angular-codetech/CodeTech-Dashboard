import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../core/auth/auth.service';
import { API_BASE_URL } from '../../../core/config/api';
import { LanguageService } from '../../../core/services/language.service';
import { environment } from '../../../../environments/environment';
import type { NotificationDto } from '../models/notification.api';
import { NotificationsService } from './notifications.service';

const base = environment.apiUrl;
const LIST = `${base}/admin/notifications`;
const COUNT = `${LIST}/unread-count`;

const SESSION = {
  token: 't',
  email: 'admin@codetech.sa',
  name: 'أحمد محمد',
  roleKey: 'roles.superAdmin',
};

function row(id: string, over: Partial<NotificationDto> = {}): NotificationDto {
  return {
    id,
    type: 'contact_request.received',
    title: 'طلب بدء مشروع جديد',
    body: 'أحمد علي · REQ-00042',
    target: {
      type: 'contact_request',
      inbox: 'project-requests',
      id: 42,
      route: '/project-requests/42',
      api: '/api/v1/admin/project-requests/42',
    },
    is_read: false,
    read_at: null,
    created_at: '2026-11-29T09:15:00.000000Z',
    ...over,
  };
}

function listBody(data: NotificationDto[], page = 1, last = 1, unread = data.length) {
  return {
    data,
    links: { first: null, last: null, prev: null, next: null },
    meta: {
      current_page: page,
      from: 1,
      last_page: last,
      path: LIST,
      per_page: 10,
      to: data.length,
      total: data.length,
      unread_count: unread,
    },
  };
}

function setVisibility(state: 'visible' | 'hidden'): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('NotificationsService', () => {
  function setup(options: { signedIn?: boolean } = {}) {
    localStorage.clear();
    sessionStorage.clear();
    if (options.signedIn) {
      sessionStorage.setItem('codetech.session', JSON.stringify(SESSION));
    }
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([])),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: base },
      ],
    });
    const service = TestBed.inject(NotificationsService);
    TestBed.tick();
    return {
      service,
      http: TestBed.inject(HttpTestingController),
      auth: TestBed.inject(AuthService),
    };
  }

  beforeEach(() => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(document, 'visibilityState');
    TestBed.inject(HttpTestingController).verify();
  });

  describe('unread count polling', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    it('asks for the badge number as soon as a session exists, then every 60 seconds', () => {
      const { service, http } = setup({ signedIn: true });
      vi.advanceTimersByTime(0);
      http.expectOne(COUNT).flush({ data: { unread_count: 3 } });
      expect(service.unreadCount()).toBe(3);
      expect(service.badge()).toBe('3');

      vi.advanceTimersByTime(59_000);
      http.expectNone(COUNT);
      vi.advanceTimersByTime(1_000);
      http.expectOne(COUNT).flush({ data: { unread_count: 4 } });
      expect(service.unreadCount()).toBe(4);
    });

    it('sends the request as a GET with no body to the documented path', () => {
      const { http } = setup({ signedIn: true });
      vi.advanceTimersByTime(0);
      const request = http.expectOne(COUNT);
      expect(request.request.method).toBe('GET');
      request.flush({ data: { unread_count: 0 } });
    });

    it('pauses while the tab is hidden and asks once when it is visible again', () => {
      const { http } = setup({ signedIn: true });
      vi.advanceTimersByTime(0);
      http.expectOne(COUNT).flush({ data: { unread_count: 0 } });

      setVisibility('hidden');
      vi.advanceTimersByTime(180_000);
      http.expectNone(COUNT);

      setVisibility('visible');
      http.expectOne(COUNT).flush({ data: { unread_count: 2 } });
      vi.advanceTimersByTime(0);
      http.expectNone(COUNT);
    });

    it('does not poll without a session', () => {
      const { http } = setup();
      vi.advanceTimersByTime(180_000);
      http.expectNone(COUNT);
    });

    it('stops polling and clears the state on logout', () => {
      const { service, http, auth } = setup({ signedIn: true });
      vi.advanceTimersByTime(0);
      http.expectOne(COUNT).flush({ data: { unread_count: 5 } });
      expect(service.badge()).toBe('5');

      auth.expireSession();
      TestBed.tick();
      expect(service.unreadCount()).toBe(0);
      expect(service.badge()).toBe('');
      vi.advanceTimersByTime(180_000);
      http.expectNone(COUNT);
    });

    it('stops polling when the token is rejected with a 401', () => {
      const { http } = setup({ signedIn: true });
      vi.advanceTimersByTime(0);
      http.expectOne(COUNT).flush({ message: 'Unauthenticated.' }, { status: 401, statusText: '' });
      vi.advanceTimersByTime(180_000);
      http.expectNone(COUNT);
    });

    it('keeps polling after a transient failure and keeps the last badge', () => {
      const { service, http } = setup({ signedIn: true });
      vi.advanceTimersByTime(0);
      http.expectOne(COUNT).flush({ data: { unread_count: 2 } });
      vi.advanceTimersByTime(60_000);
      http.expectOne(COUNT).flush({ message: 'boom' }, { status: 500, statusText: '' });
      expect(service.unreadCount()).toBe(2);
      vi.advanceTimersByTime(60_000);
      http.expectOne(COUNT).flush({ data: { unread_count: 6 } });
      expect(service.unreadCount()).toBe(6);
    });

    it('does not stack requests when one is still in flight', () => {
      const { http } = setup({ signedIn: true });
      vi.advanceTimersByTime(0);
      const first = http.expectOne(COUNT);
      vi.advanceTimersByTime(60_000);
      http.expectNone(COUNT);
      first.flush({ data: { unread_count: 1 } });
    });
  });

  describe('badge', () => {
    it('hides at 0, shows the number up to 9, then 9+', () => {
      const { service } = setup();
      service.unreadCount.set(0);
      expect(service.badge()).toBe('');
      service.unreadCount.set(9);
      expect(service.badge()).toBe('9');
      service.unreadCount.set(10);
      expect(service.badge()).toBe('9+');
    });
  });

  describe('list', () => {
    it('loads the first page, newest first, and takes the badge from meta.unread_count', () => {
      const { service, http } = setup();
      service.load();
      expect(service.status()).toBe('loading');

      const request = http.expectOne((req) => req.url === LIST);
      expect(request.request.method).toBe('GET');
      expect(request.request.params.get('per_page')).toBe('10');
      expect(request.request.params.get('page')).toBe('1');
      request.flush(listBody([row('a'), row('b', { is_read: true })], 1, 1, 7));

      expect(service.status()).toBe('ready');
      expect(service.items().map((item) => item.id)).toEqual(['a', 'b']);
      expect(service.unreadCount()).toBe(7);
      expect(service.hasMore()).toBe(false);
    });

    it('is ready and empty when the user has no notifications', () => {
      const { service, http } = setup();
      service.load();
      http.expectOne((req) => req.url === LIST).flush(listBody([], 1, 1, 0));
      expect(service.status()).toBe('ready');
      expect(service.items()).toEqual([]);
    });

    it('reports an error state, and retry loads again', () => {
      const { service, http } = setup();
      service.load();
      http
        .expectOne((req) => req.url === LIST)
        .flush({ message: 'boom' }, { status: 500, statusText: '' });
      expect(service.status()).toBe('error');

      service.load();
      expect(service.status()).toBe('loading');
      http.expectOne((req) => req.url === LIST).flush(listBody([row('a')]));
      expect(service.status()).toBe('ready');
    });

    it('reports an offline state when the request never reaches the server', () => {
      const { service, http } = setup();
      service.load();
      http.expectOne((req) => req.url === LIST).error(new ProgressEvent('error'));
      expect(service.status()).toBe('offline');
    });

    it('keeps the rows it has when a refresh fails', () => {
      const { service, http } = setup();
      service.load();
      http.expectOne((req) => req.url === LIST).flush(listBody([row('a')]));
      service.load();
      http
        .expectOne((req) => req.url === LIST)
        .flush({ message: 'boom' }, { status: 500, statusText: '' });
      expect(service.status()).toBe('ready');
      expect(service.items()).toHaveLength(1);
    });

    it('reloads the list in the new language when the dashboard language changes', () => {
      const { service, http } = setup();
      service.load();
      http.expectOne((req) => req.url === LIST).flush(listBody([row('a')]));

      TestBed.inject(LanguageService).set('en');
      TestBed.tick();
      http
        .expectOne((req) => req.url === LIST)
        .flush(listBody([row('a', { title: 'New project request' })]));
      expect(service.items()[0]?.title).toBe('New project request');
    });
  });

  describe('load more', () => {
    function firstPage() {
      const ctx = setup();
      ctx.service.load();
      ctx.http.expectOne((req) => req.url === LIST).flush(listBody([row('a'), row('b')], 1, 2, 2));
      return ctx;
    }

    it('appends the next page and stops at the last one', () => {
      const { service, http } = firstPage();
      expect(service.hasMore()).toBe(true);

      service.loadMore();
      expect(service.loadingMore()).toBe(true);
      const request = http.expectOne((req) => req.url === LIST);
      expect(request.request.params.get('page')).toBe('2');
      request.flush(listBody([row('c')], 2, 2, 2));

      expect(service.items().map((item) => item.id)).toEqual(['a', 'b', 'c']);
      expect(service.loadingMore()).toBe(false);
      expect(service.hasMore()).toBe(false);
      service.loadMore();
      http.expectNone((req) => req.url === LIST);
    });

    it('does not repeat a row that moved onto the next page', () => {
      const { service, http } = firstPage();
      service.loadMore();
      http.expectOne((req) => req.url === LIST).flush(listBody([row('b'), row('c')], 2, 2, 2));
      expect(service.items().map((item) => item.id)).toEqual(['a', 'b', 'c']);
    });

    it('ignores a second request while one is running', () => {
      const { service, http } = firstPage();
      service.loadMore();
      service.loadMore();
      http.expectOne((req) => req.url === LIST).flush(listBody([row('c')], 2, 2, 2));
    });

    it('keeps the loaded rows and offers a retry when the next page fails', () => {
      const { service, http } = firstPage();
      service.loadMore();
      http
        .expectOne((req) => req.url === LIST)
        .flush({ message: 'boom' }, { status: 500, statusText: '' });
      expect(service.loadMoreFailed()).toBe(true);
      expect(service.items()).toHaveLength(2);
      expect(service.hasMore()).toBe(true);

      service.loadMore();
      expect(service.loadMoreFailed()).toBe(false);
      http.expectOne((req) => req.url === LIST).flush(listBody([row('c')], 2, 2, 2));
      expect(service.items()).toHaveLength(3);
    });
  });

  describe('mark as read', () => {
    function loaded() {
      const ctx = setup();
      ctx.service.load();
      ctx.http
        .expectOne((req) => req.url === LIST)
        .flush(listBody([row('9f1c'), row('b', { is_read: true, read_at: 'x' })], 1, 1, 3));
      return ctx;
    }

    it('marks the row and lowers the badge before the server answers', () => {
      const { service, http } = loaded();
      service.markRead('9f1c');
      expect(service.items()[0]?.read).toBe(true);
      expect(service.unreadCount()).toBe(2);

      const request = http.expectOne(`${LIST}/9f1c/read`);
      expect(request.request.method).toBe('PATCH');
      request.flush({
        data: row('9f1c', { is_read: true, read_at: '2026-11-29T09:20:00.000000Z' }),
      });
      expect(service.items()[0]?.readAt).toBe('2026-11-29T09:20:00.000000Z');
      http.expectOne(COUNT).flush({ data: { unread_count: 2 } });
      expect(service.unreadCount()).toBe(2);
    });

    it('does nothing for a row that is already read', () => {
      const { service, http } = loaded();
      service.markRead('b');
      http.expectNone(`${LIST}/b/read`);
      expect(service.unreadCount()).toBe(3);
    });

    it('puts the row back and reports the failure when the call fails', () => {
      const { service, http } = loaded();
      service.markRead('9f1c');
      http
        .expectOne(`${LIST}/9f1c/read`)
        .flush({ message: 'boom' }, { status: 500, statusText: '' });
      expect(service.items()[0]?.read).toBe(false);
      expect(service.actionError()).toBe('read');
      http.expectOne(COUNT).flush({ data: { unread_count: 3 } });
      expect(service.unreadCount()).toBe(3);
    });

    it('drops a notification the server no longer has', () => {
      const { service, http } = loaded();
      service.markRead('9f1c');
      http
        .expectOne(`${LIST}/9f1c/read`)
        .flush(
          { message: 'The requested resource was not found.' },
          { status: 404, statusText: '' },
        );
      expect(service.items().map((item) => item.id)).toEqual(['b']);
      expect(service.actionError()).toBeNull();
      http.expectOne(COUNT).flush({ data: { unread_count: 2 } });
    });
  });

  describe('mark all as read', () => {
    function loaded() {
      const ctx = setup();
      ctx.service.load();
      ctx.http.expectOne((req) => req.url === LIST).flush(listBody([row('a'), row('b')], 1, 1, 2));
      return ctx;
    }

    it('marks every row and sets the badge from the answer', () => {
      const { service, http } = loaded();
      service.markAllRead();
      expect(service.markingAll()).toBe(true);
      const request = http.expectOne(`${LIST}/read-all`);
      expect(request.request.method).toBe('POST');
      request.flush({ data: { unread_count: 0 } });

      expect(service.items().every((item) => item.read)).toBe(true);
      expect(service.unreadCount()).toBe(0);
      expect(service.markingAll()).toBe(false);
    });

    it('ignores a second click while the first is running', () => {
      const { service, http } = loaded();
      service.markAllRead();
      service.markAllRead();
      http.expectOne(`${LIST}/read-all`).flush({ data: { unread_count: 0 } });
    });

    it('keeps the rows unread and reports the failure when the call fails', () => {
      const { service, http } = loaded();
      service.markAllRead();
      http
        .expectOne(`${LIST}/read-all`)
        .flush({ message: 'boom' }, { status: 500, statusText: '' });
      expect(service.items().some((item) => item.read)).toBe(false);
      expect(service.unreadCount()).toBe(2);
      expect(service.actionError()).toBe('readAll');
      expect(service.markingAll()).toBe(false);
    });
  });

  describe('delete', () => {
    function loaded() {
      const ctx = setup();
      ctx.service.load();
      ctx.http
        .expectOne((req) => req.url === LIST)
        .flush(listBody([row('a'), row('b', { is_read: true })], 1, 1, 1));
      return ctx;
    }

    it('removes an unread row and lowers the badge', () => {
      const { service, http } = loaded();
      service.remove('a');
      const request = http.expectOne(`${LIST}/a`);
      expect(request.request.method).toBe('DELETE');
      request.flush('', { status: 204, statusText: 'No Content' });

      expect(service.items().map((item) => item.id)).toEqual(['b']);
      expect(service.unreadCount()).toBe(0);
      http.expectOne(COUNT).flush({ data: { unread_count: 0 } });
    });

    it('leaves the badge alone when the row was already read', () => {
      const { service, http } = loaded();
      service.remove('b');
      http.expectOne(`${LIST}/b`).flush('', { status: 204, statusText: 'No Content' });
      expect(service.unreadCount()).toBe(1);
      http.expectOne(COUNT).flush({ data: { unread_count: 1 } });
    });

    it('keeps the row and reports the failure when the call fails', () => {
      const { service, http } = loaded();
      service.remove('a');
      http.expectOne(`${LIST}/a`).flush({ message: 'boom' }, { status: 500, statusText: '' });
      expect(service.items()).toHaveLength(2);
      expect(service.actionError()).toBe('delete');
    });

    it('treats a 404 as already gone', () => {
      const { service, http } = loaded();
      service.remove('a');
      http.expectOne(`${LIST}/a`).flush({ message: 'nf' }, { status: 404, statusText: '' });
      expect(service.items().map((item) => item.id)).toEqual(['b']);
      expect(service.actionError()).toBeNull();
      http.expectOne(COUNT).flush({ data: { unread_count: 0 } });
    });
  });
});
