import { Component } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { API_BASE_URL } from '../../../../core/config/api';
import { LanguageService } from '../../../../core/services/language.service';
import { environment } from '../../../../../environments/environment';
import type { NotificationDto } from '../../models/notification.api';
import { NotificationsService } from '../../services/notifications.service';
import { NotificationsPanel } from './notifications-panel';

@Component({ template: '' })
class Stub {}

const base = environment.apiUrl;
const LIST = `${base}/admin/notifications`;
const COUNT = `${LIST}/unread-count`;

function row(id: string, over: Partial<NotificationDto> = {}): NotificationDto {
  return {
    id,
    type: 'contact_request.received',
    title: 'طلب بدء مشروع جديد',
    body: 'أحمد علي من شركة الأفق · REQ-00042',
    target: {
      type: 'contact_request',
      inbox: 'project-requests',
      id: 42,
      route: '/project-requests/42',
      api: '/api/v1/admin/project-requests/42',
    },
    is_read: false,
    read_at: null,
    created_at: new Date(Date.now() - 5 * 60_000).toISOString(),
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

describe('NotificationsPanel', () => {
  let fixture: ComponentFixture<NotificationsPanel>;
  let service: NotificationsService;
  let http: HttpTestingController;
  let root: HTMLElement;

  function setup() {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'contact',
            children: [
              { path: 'start/:id', component: Stub },
              { path: 'inquiries/:id', component: Stub },
            ],
          },
        ]),
        provideHttpClient(withInterceptors([])),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: base },
      ],
    });
    service = TestBed.inject(NotificationsService);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(NotificationsPanel);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  function show(body: ReturnType<typeof listBody>) {
    service.load();
    fixture.detectChanges();
    http.expectOne((req) => req.url === LIST).flush(body);
    fixture.detectChanges();
  }

  const rows = () => [...root.querySelectorAll<HTMLElement>('.note-row')];
  const text = () => root.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const button = (selector: string) => root.querySelector<HTMLButtonElement>(selector);

  afterEach(() => {
    http.verify();
  });

  it('shows three skeleton rows while the first page loads', () => {
    setup();
    service.load();
    fixture.detectChanges();
    expect(root.querySelectorAll('.note-row--skeleton')).toHaveLength(3);
    expect(root.querySelector('[aria-busy="true"]')).not.toBeNull();
    http.expectOne((req) => req.url === LIST).flush(listBody([]));
  });

  it('shows «لا توجد إشعارات» when there are none', () => {
    setup();
    show(listBody([], 1, 1, 0));
    expect(text()).toContain('لا توجد إشعارات');
    expect(rows()).toHaveLength(0);
  });

  it('draws a row with its icon, title, body, relative time and unread dot', () => {
    setup();
    show(listBody([row('a'), row('b', { is_read: true, body: null, type: 'something.new' })]));

    const [first, second] = rows();
    expect(first?.querySelector('.note__icon i')?.className).toContain('pi-envelope');
    expect(first?.querySelector('strong')?.textContent).toBe('طلب بدء مشروع جديد');
    expect(first?.textContent).toContain('أحمد علي من شركة الأفق · REQ-00042');
    expect(first?.querySelector('.note__time')?.textContent?.trim()).toBe(
      new Intl.RelativeTimeFormat('ar', { numeric: 'auto' }).format(-5, 'minute'),
    );
    expect(first?.querySelector('.note')?.classList.contains('is-unread')).toBe(true);
    expect(first?.querySelector('.note__dot')).not.toBeNull();

    expect(second?.querySelector('.note__icon i')?.className).toContain('pi-bell');
    expect(second?.querySelector('.note')?.classList.contains('is-unread')).toBe(false);
    expect(second?.querySelector('.note__dot')).toBeNull();
  });

  it('shows the Arabic header, «mark all as read» and enables it only with unread rows', () => {
    setup();
    show(listBody([row('a')], 1, 1, 1));
    expect(root.querySelector('h2')?.textContent).toBe('الإشعارات');
    expect(button('.notes__link')?.textContent?.trim()).toBe('تحديد الكل كمقروء');
    expect(button('.notes__link')?.disabled).toBe(false);

    service.unreadCount.set(0);
    fixture.detectChanges();
    expect(button('.notes__link')?.disabled).toBe(true);
  });

  it('switches every label to English with the dashboard language', () => {
    setup();
    TestBed.inject(LanguageService).set('en');
    show(listBody([row('a', { title: 'New project request', body: null })], 1, 1, 1));
    expect(root.querySelector('h2')?.textContent).toBe('Notifications');
    expect(button('.notes__link')?.textContent?.trim()).toBe('Mark All As Read');
    expect(root.querySelector('.note__time')?.textContent?.trim()).toBe('5 minutes ago');
    expect(button('.note__remove')?.getAttribute('aria-label')).toBe('Delete Notification');
  });

  it('shows a localized empty state in English', () => {
    setup();
    TestBed.inject(LanguageService).set('en');
    show(listBody([], 1, 1, 0));
    expect(text()).toContain('No Notifications');
  });

  it('marks all as read from the header link', () => {
    setup();
    show(listBody([row('a'), row('b')], 1, 1, 2));
    button('.notes__link')?.click();
    const request = http.expectOne(`${LIST}/read-all`);
    expect(request.request.method).toBe('POST');
    request.flush({ data: { unread_count: 0 } });
    fixture.detectChanges();

    expect(root.querySelectorAll('.note.is-unread')).toHaveLength(0);
    expect(root.querySelector('.note__dot')).toBeNull();
    expect(button('.notes__link')?.disabled).toBe(true);
  });

  it('opens the request: marks the row read, closes the panel and navigates', async () => {
    setup();
    show(listBody([row('9f1c')], 1, 1, 1));
    let closed = 0;
    fixture.componentInstance.closed.subscribe(() => closed++);

    button('.note')?.click();
    fixture.detectChanges();
    expect(service.items()[0]?.read).toBe(true);
    expect(service.unreadCount()).toBe(0);
    expect(closed).toBe(1);

    http.expectOne(`${LIST}/9f1c/read`).flush({ data: row('9f1c', { is_read: true }) });
    http.expectOne(COUNT).flush({ data: { unread_count: 0 } });
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/contact/start/42');
  });

  it('opens an inquiry in the inquiries inbox', async () => {
    setup();
    const inquiry = row('i1', {
      target: {
        type: 'contact_request',
        inbox: 'inquiries',
        id: 7,
        route: '/inquiries/7',
        api: '/api/v1/admin/inquiries/7',
      },
    });
    show(listBody([inquiry], 1, 1, 1));
    button('.note')?.click();
    http.expectOne(`${LIST}/i1/read`).flush({ data: row('i1', { is_read: true }) });
    http.expectOne(COUNT).flush({ data: { unread_count: 0 } });
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/contact/inquiries/7');
  });

  it('marks a row without a target read but stays on the page', async () => {
    setup();
    show(listBody([row('n1', { target: null })], 1, 1, 1));
    const router = TestBed.inject(Router);
    button('.note')?.click();
    http.expectOne(`${LIST}/n1/read`).flush({ data: row('n1', { target: null, is_read: true }) });
    http.expectOne(COUNT).flush({ data: { unread_count: 0 } });
    await fixture.whenStable();
    expect(router.url).toBe('/');
    expect(service.items()[0]?.read).toBe(true);
  });

  it('does not navigate to a route the app does not have', async () => {
    setup();
    const unknown = row('u1', {
      target: {
        type: 'contact_request',
        inbox: 'orders',
        id: 3,
        route: '/orders/3',
        api: '/api/v1/admin/orders/3',
      },
    });
    show(listBody([unknown], 1, 1, 1));
    button('.note')?.click();
    http.expectOne(`${LIST}/u1/read`).flush({ data: row('u1', { is_read: true }) });
    http.expectOne(COUNT).flush({ data: { unread_count: 0 } });
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/');
  });

  it('deletes a row from its × button', () => {
    setup();
    show(listBody([row('a'), row('b')], 1, 1, 2));
    button('.note__remove')?.click();
    const request = http.expectOne(`${LIST}/a`);
    expect(request.request.method).toBe('DELETE');
    request.flush('', { status: 204, statusText: 'No Content' });
    http.expectOne(COUNT).flush({ data: { unread_count: 1 } });
    fixture.detectChanges();
    expect(rows()).toHaveLength(1);
  });

  it('tells the user when an action fails', () => {
    setup();
    show(listBody([row('a')], 1, 1, 1));
    button('.note__remove')?.click();
    http.expectOne(`${LIST}/a`).flush({ message: 'boom' }, { status: 500, statusText: '' });
    fixture.detectChanges();
    expect(root.querySelector('.notes__alert')?.textContent).toContain('تعذر إكمال العملية');
    expect(rows()).toHaveLength(1);
  });

  it('shows an error with a retry that loads again', () => {
    setup();
    service.load();
    http
      .expectOne((req) => req.url === LIST)
      .flush({ message: 'boom' }, { status: 500, statusText: '' });
    fixture.detectChanges();
    expect(text()).toContain('تعذر تحميل الإشعارات');

    root.querySelector<HTMLButtonElement>('app-button button')?.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.note-row--skeleton')).toHaveLength(3);
    http.expectOne((req) => req.url === LIST).flush(listBody([row('a')]));
    fixture.detectChanges();
    expect(rows()).toHaveLength(1);
  });

  it('says so when the connection is down', () => {
    setup();
    service.load();
    http.expectOne((req) => req.url === LIST).error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(text()).toContain('لا يوجد اتصال بالإنترنت');
  });

  it('offers «عرض المزيد» only while pages remain and appends the next one', () => {
    setup();
    show(listBody([row('a')], 1, 2, 1));
    const more = () => root.querySelector<HTMLButtonElement>('.notes__more app-button button');
    expect(more()?.textContent?.trim()).toBe('عرض المزيد');

    more()?.click();
    fixture.detectChanges();
    expect(more()?.disabled).toBe(true);
    expect(more()?.textContent?.trim()).toBe('جار التحميل');
    const request = http.expectOne((req) => req.url === LIST);
    expect(request.request.params.get('page')).toBe('2');
    request.flush(listBody([row('b')], 2, 2, 1));
    fixture.detectChanges();

    expect(rows()).toHaveLength(2);
    expect(more()).toBeNull();
  });

  it('shows a message and a retry when loading more fails', () => {
    setup();
    show(listBody([row('a')], 1, 2, 1));
    root.querySelector<HTMLButtonElement>('.notes__more app-button button')?.click();
    http
      .expectOne((req) => req.url === LIST)
      .flush({ message: 'boom' }, { status: 500, statusText: '' });
    fixture.detectChanges();

    expect(root.querySelector('.notes__more .notes__alert')?.textContent).toContain(
      'تعذر تحميل المزيد',
    );
    expect(root.querySelector('.notes__more app-button button')?.textContent?.trim()).toBe(
      'إعادة المحاولة',
    );
    expect(rows()).toHaveLength(1);
  });
});
