import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { Route } from '@angular/router';
import { MessageService } from 'primeng/api';

import { environment } from '../../../../../environments/environment';
import { routes } from '../../../../app.routes';
import { authSession } from '../../../../core/auth/auth-session.fixture';
import { AuthService } from '../../../../core/auth/auth.service';
import { apiUrl } from '../../../../core/config/api';
import { seoLeaveGuard } from '../../utils/seo-leave.guard';
import { SeoPage } from './seo';

const SEO = apiUrl(environment.apiUrl, 'admin/seo');
const SEO_GRANTS = ['seo.view', 'seo.create', 'seo.update', 'seo.delete'] as const;

function findRoute(list: readonly Route[], path: string): Route | undefined {
  for (const route of list) {
    if (route.path === path) {
      return route;
    }
    const nested = route.children ? findRoute(route.children, path) : undefined;
    if (nested) {
      return nested;
    }
  }
  return undefined;
}

describe('SeoPage leave confirmation', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function render() {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [SeoPage],
      providers: [
        MessageService,
        provideHttpClient(withInterceptors([])),
        provideHttpClientTesting(),
      ],
    });
    TestBed.inject(AuthService).session.set(
      authSession({
        token: 't',
        email: 'admin@codetech.sa',
        name: 'Admin',
        profileLoaded: true,
        permissions: [...SEO_GRANTS],
      }),
    );
    const fixture = TestBed.createComponent(SeoPage);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .expectOne(SEO)
      .flush({
        data: [
          {
            page: 'global',
            meta_title: { ar: 'إعدادات SEO', en: 'SEO' },
            slug: 'site',
            meta_keywords: { ar: [], en: [] },
            meta_description: { ar: '', en: '' },
            thumbnail: null,
            thumbnail_title: { ar: '', en: '' },
            thumbnail_alt: { ar: '', en: '' },
            updated_by: null,
            updated_at: null,
          },
        ],
      });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const ask = vi.spyOn(fixture.componentInstance['confirm'](), 'ask');
    TestBed.inject(HttpTestingController).verify();
    return { fixture, root, ask };
  }

  function typeDescription(fixture: { detectChanges(): void }, root: HTMLElement, value: string) {
    const description = root.querySelector<HTMLTextAreaElement>('#seo-description')!;
    description.value = value;
    description.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  it('leaves without asking while nothing was edited', async () => {
    const { fixture, ask } = render();

    expect(await fixture.componentInstance.canLeave()).toBe(true);
    expect(ask).not.toHaveBeenCalled();
  });

  it('asks before leaving with unsaved edits and follows the answer', async () => {
    const { fixture, root, ask } = render();
    typeDescription(fixture, root, 'Hello');

    ask.mockResolvedValueOnce(false);
    expect(await fixture.componentInstance.canLeave()).toBe(false);

    ask.mockResolvedValueOnce(true);
    expect(await fixture.componentInstance.canLeave()).toBe(true);

    expect(ask).toHaveBeenCalledTimes(2);
    expect(ask).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'مغادرة بدون حفظ؟',
        confirmLabel: 'مغادرة',
        danger: true,
      }),
    );
  });

  it('still asks when the unsaved page is not the tab on screen', async () => {
    const { fixture, root, ask } = render();
    typeDescription(fixture, root, 'Hello');
    root.querySelectorAll<HTMLButtonElement>('app-page-tabs [role="tab"]')[3].click();
    fixture.detectChanges();
    ask.mockResolvedValue(false);

    expect(await fixture.componentInstance.canLeave()).toBe(false);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('stops asking once the edits are reverted', async () => {
    const { fixture, root, ask } = render();
    typeDescription(fixture, root, 'Hello');
    fixture.componentInstance.revert();
    fixture.detectChanges();

    expect(await fixture.componentInstance.canLeave()).toBe(true);
    expect(ask).not.toHaveBeenCalled();
  });

  it('is wired to the /seo route through the shared leave guard', () => {
    expect(findRoute(routes, 'seo')?.canDeactivate).toEqual([seoLeaveGuard]);
  });
});
