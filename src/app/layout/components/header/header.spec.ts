import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../core/auth/auth.service';
import { API_BASE_URL } from '../../../core/config/api';
import { LanguageService } from '../../../core/services/language.service';
import { environment } from '../../../../environments/environment';
import { NotificationsService } from '../../../features/notifications/services/notifications.service';
import { Header } from './header';

const base = environment.apiUrl;
const COUNT = `${base}/admin/notifications/unread-count`;
const LIST = `${base}/admin/notifications`;

const SESSION = {
  token: 't',
  email: 'admin@codetech.sa',
  name: 'أحمد محمد',
  roleKey: 'roles.superAdmin',
};

describe('Header notifications bell', () => {
  let http: HttpTestingController;

  function render(signedIn = true) {
    localStorage.clear();
    sessionStorage.clear();
    if (signedIn) {
      sessionStorage.setItem('codetech.session', JSON.stringify(SESSION));
    }
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([])),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: base },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Header);
    fixture.detectChanges();
    return fixture;
  }

  function badge(root: HTMLElement): string | null {
    return root.querySelector('.topbar__badge')?.textContent?.trim() ?? null;
  }

  function bell(root: HTMLElement): HTMLElement | null {
    return root.querySelector(
      'button[aria-label^="الإشعارات"], button[aria-label^="Notifications"]',
    );
  }

  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(document, 'visibilityState');
    http.verify();
  });

  it('loads the badge number from the API when the dashboard opens', () => {
    const fixture = render();
    const root = fixture.nativeElement as HTMLElement;
    expect(badge(root)).toBeNull();

    vi.advanceTimersByTime(0);
    http.expectOne(COUNT).flush({ data: { unread_count: 3 } });
    fixture.detectChanges();

    expect(badge(root)).toBe('3');
    expect(bell(root)?.getAttribute('aria-label')).toBe('الإشعارات (3)');
  });

  it('hides the badge at 0 and shows 9+ above 9', () => {
    const fixture = render();
    const root = fixture.nativeElement as HTMLElement;
    vi.advanceTimersByTime(0);
    http.expectOne(COUNT).flush({ data: { unread_count: 0 } });
    fixture.detectChanges();
    expect(badge(root)).toBeNull();
    expect(bell(root)?.getAttribute('aria-label')).toBe('الإشعارات');

    vi.advanceTimersByTime(60_000);
    http.expectOne(COUNT).flush({ data: { unread_count: 12 } });
    fixture.detectChanges();
    expect(badge(root)).toBe('9+');
  });

  it('drops the badge and stops asking after logout', () => {
    const fixture = render();
    const root = fixture.nativeElement as HTMLElement;
    vi.advanceTimersByTime(0);
    http.expectOne(COUNT).flush({ data: { unread_count: 4 } });
    fixture.detectChanges();
    expect(badge(root)).toBe('4');

    TestBed.inject(AuthService).expireSession();
    TestBed.tick();
    fixture.detectChanges();
    expect(badge(root)).toBeNull();
    vi.advanceTimersByTime(180_000);
    http.expectNone(COUNT);
  });

  it('does not ask for notifications without a session', () => {
    render(false);
    vi.advanceTimersByTime(120_000);
    http.expectNone(COUNT);
  });

  it('labels the bell in English', () => {
    const fixture = render();
    TestBed.inject(LanguageService).set('en');
    fixture.detectChanges();
    vi.advanceTimersByTime(0);
    http.expectOne(COUNT).flush({ data: { unread_count: 2 } });
    fixture.detectChanges();
    expect(bell(fixture.nativeElement as HTMLElement)?.getAttribute('aria-label')).toBe(
      'Notifications (2)',
    );
  });

  it('asks for the first page each time the dropdown opens', () => {
    const fixture = render();
    vi.advanceTimersByTime(0);
    http.expectOne(COUNT).flush({ data: { unread_count: 2 } });

    fixture.componentInstance.refreshNotifications();
    const request = http.expectOne((req) => req.url === LIST);
    expect(request.request.params.get('page')).toBe('1');
    request.flush({
      data: [],
      links: { first: null, last: null, prev: null, next: null },
      meta: {
        current_page: 1,
        from: null,
        last_page: 1,
        path: LIST,
        per_page: 10,
        to: null,
        total: 0,
        unread_count: 0,
      },
    });
    expect(TestBed.inject(NotificationsService).unreadCount()).toBe(0);
  });
});
