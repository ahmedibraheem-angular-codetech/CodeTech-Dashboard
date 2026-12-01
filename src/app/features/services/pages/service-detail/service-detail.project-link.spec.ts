import { Component, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { MessageService } from 'primeng/api';

import { authSession } from '../../../../core/auth/auth-session.fixture';
import { AuthService } from '../../../../core/auth/auth.service';
import { API_LATENCY_MS } from '../../../../core/config/latency';
import { LanguageService } from '../../../../core/services/language.service';
import { ProjectsService } from '../../../projects/services/projects.service';
import { ProjectsMemoryService } from '../../../projects/testing/projects.memory';
import { ServicesService } from '../../services/services.service';
import { ServicesMemoryService } from '../../testing/services.memory';
import { ServiceDetailPage } from './service-detail';

@Component({ template: '' })
class RouteStub {}

const GRANTS = ['services.view', 'projects.view', 'projects.update'] as const;

describe('ServiceDetailPage related-project cards', () => {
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
    vi.restoreAllMocks();
    TestBed.inject(LanguageService).set('ar');
  });

  async function settle(harness: RouterTestingHarness) {
    await new Promise((resolve) => setTimeout(resolve, 20));
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  async function openProjectsTab() {
    TestBed.configureTestingModule({
      providers: [
        MessageService,
        { provide: API_LATENCY_MS, useValue: 0 },
        { provide: ServicesService, useClass: ServicesMemoryService },
        { provide: ProjectsService, useClass: ProjectsMemoryService },
        provideRouter(
          [
            { path: 'projects/:id', component: RouteStub },
            {
              path: 'services/:id',
              component: ServiceDetailPage,
              data: { breadcrumb: ':id' },
            },
          ],
          withComponentInputBinding(),
        ),
      ],
    });
    localStorage.setItem('codetech.language', 'ar');
    TestBed.inject(LanguageService).set('ar');
    TestBed.inject(AuthService).session.set(
      authSession({
        token: 't',
        email: 'admin@codetech.sa',
        name: 'Admin',
        profileLoaded: true,
        permissions: [...GRANTS],
      }),
    );
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(
      '/services/web-development',
      ServiceDetailPage as Type<ServiceDetailPage>,
    );
    await settle(harness);
    const root = harness.routeNativeElement as HTMLElement;
    [...root.querySelectorAll<HTMLElement>('app-page-tabs [role="tab"]')]
      .find((tab) => tab.textContent?.includes('مشاريع الخدمة'))
      ?.click();
    await settle(harness);
    return { harness, root, router: TestBed.inject(Router) };
  }

  function publishCalls() {
    const services = vi.spyOn(TestBed.inject(ServicesService), 'setProjectVisible');
    const projects = vi.spyOn(TestBed.inject(ProjectsService), 'setPublished');
    return () => services.mock.calls.length + projects.mock.calls.length;
  }

  it('keeps the switch outside the link', async () => {
    const { root } = await openProjectsTab();
    const toggles = root.querySelectorAll('app-service-project-card p-toggleswitch');

    expect(toggles.length).toBeGreaterThan(0);
    toggles.forEach((toggle) => expect(toggle.closest('a')).toBeNull());
  });

  it('does not navigate when the switch is clicked, and changes the state once', async () => {
    const { harness, root, router } = await openProjectsTab();
    const calls = publishCalls();
    const before = router.url;

    root.querySelector<HTMLElement>('app-service-project-card p-toggleswitch')?.click();
    await settle(harness);

    expect(router.url).toBe(before);
    expect(router.url).toBe('/services/web-development');
    expect(calls()).toBe(1);
  });

  it('does not navigate when the switch input itself is clicked', async () => {
    const { harness, root, router } = await openProjectsTab();
    const calls = publishCalls();

    root.querySelector<HTMLInputElement>('app-service-project-card p-toggleswitch input')?.click();
    await settle(harness);

    expect(router.url).toBe('/services/web-development');
    expect(calls()).toBe(1);
  });

  it('navigates to the project when the rest of the card is clicked', async () => {
    const { harness, root, router } = await openProjectsTab();
    const calls = publishCalls();
    const link = root.querySelector<HTMLAnchorElement>('a.service-detail__project')!;
    const href = link.getAttribute('href');

    link.querySelector<HTMLElement>('h3')?.click();
    await settle(harness);

    expect(href).toMatch(/^\/projects\/.+/);
    expect(router.url).toBe(href);
    expect(calls()).toBe(0);
  });
});
