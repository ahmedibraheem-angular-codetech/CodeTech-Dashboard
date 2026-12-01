import { HttpErrorResponse } from '@angular/common/http';
import { Component, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { MessageService } from 'primeng/api';
import { throwError } from 'rxjs';

import { authSession } from '../../../../core/auth/auth-session.fixture';
import { AuthService } from '../../../../core/auth/auth.service';
import { API_LATENCY_MS } from '../../../../core/config/latency';
import { ApiError } from '../../../../core/http/api-error';
import { LanguageService } from '../../../../core/services/language.service';
import { ProjectsService } from '../../../projects/services/projects.service';
import { ProjectsMemoryService } from '../../../projects/testing/projects.memory';
import { ServicesService } from '../../services/services.service';
import { ServicesMemoryService } from '../../testing/services.memory';
import { ServiceDetailPage } from './service-detail';

@Component({ template: '' })
class RouteStub {}

describe('ServiceDetailPage delete failure', () => {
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

  async function confirmDelete(failure: unknown) {
    TestBed.configureTestingModule({
      providers: [
        MessageService,
        { provide: API_LATENCY_MS, useValue: 0 },
        { provide: ServicesService, useClass: ServicesMemoryService },
        { provide: ProjectsService, useClass: ProjectsMemoryService },
        provideRouter(
          [
            { path: 'services', component: RouteStub },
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
        permissions: ['services.view', 'services.delete', 'projects.view'],
      }),
    );
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(
      '/services/web-development',
      ServiceDetailPage as Type<ServiceDetailPage>,
    );
    await settle(harness);
    const root = harness.routeNativeElement as HTMLElement;
    const remove = vi
      .spyOn(TestBed.inject(ServicesService), 'remove')
      .mockReturnValue(throwError(() => failure));
    const toast = vi.spyOn(TestBed.inject(MessageService), 'add');

    root.querySelector<HTMLButtonElement>('.service-detail__delete')?.click();
    await settle(harness);
    [...document.body.querySelectorAll('button')]
      .find((button) => !root.contains(button) && button.textContent?.trim() === 'حذف')
      ?.click();
    await settle(harness);
    return { remove, toast, router: TestBed.inject(Router) };
  }

  it('shows a translated error toast and stays on the page when the delete returns 500', async () => {
    const { remove, toast, router } = await confirmDelete(
      new HttpErrorResponse({ status: 500, statusText: 'Server Error' }),
    );

    expect(remove).toHaveBeenCalledWith('web-development');
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith({ severity: 'error', summary: 'حدث خطأ' });
    expect(router.url).toBe('/services/web-development');
  });

  it('prefers the server message of an ApiError and does not navigate', async () => {
    const { toast, router } = await confirmDelete(new ApiError(500, 'Service is in use'));

    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith({ severity: 'error', summary: 'Service is in use' });
    expect(router.url).toBe('/services/web-development');
  });

  it('keeps the success toast and the navigation out of the failure path', async () => {
    const { toast } = await confirmDelete(new ApiError(500, null));

    expect(toast).not.toHaveBeenCalledWith(expect.objectContaining({ severity: 'success' }));
  });
});
