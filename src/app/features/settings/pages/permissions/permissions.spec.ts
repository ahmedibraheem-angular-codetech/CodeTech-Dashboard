import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { throwError } from 'rxjs';

import { environment } from '../../../../../environments/environment';
import { authSession } from '../../../../core/auth/auth-session.fixture';
import { AuthService } from '../../../../core/auth/auth.service';
import { ApiError } from '../../../../core/http/api-error';
import { LanguageService } from '../../../../core/services/language.service';
import { RolesService } from '../../services/roles.service';
import { PermissionsPage } from './permissions';

const base = environment.apiUrl;
const ROLE_GRANTS = ['roles.view', 'roles.create', 'roles.update', 'roles.delete'] as const;

const CONTENT_ROLE = { id: 2, name: 'مدير المحتوى', is_protected: false, users_count: 2 };
const ADMIN_ROLE = { id: 1, name: 'المدير العام', is_protected: true, users_count: 1 };

describe('PermissionsPage', () => {
  function render(
    roles: readonly (typeof CONTENT_ROLE | typeof ADMIN_ROLE)[] = [CONTENT_ROLE, ADMIN_ROLE],
  ) {
    TestBed.configureTestingModule({
      imports: [PermissionsPage],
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
        permissions: [...ROLE_GRANTS],
      }),
    );
    const fixture = TestBed.createComponent(PermissionsPage);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${base}/admin/permissions`).flush({
      data: {
        modules: [
          { key: 'home', label: 'الرئيسية' },
          { key: 'products', label: 'المنتجات', actions: ['view'] },
        ],
        actions: [
          { key: 'delete', label: 'حذف' },
          { key: 'update', label: 'تعديل' },
          { key: 'create', label: 'إضافة' },
          { key: 'view', label: 'عرض' },
        ],
      },
    });
    http.expectOne(`${base}/admin/roles`).flush({ data: roles });
    fixture.detectChanges();
    const selected = roles.find((role) => !role.is_protected) ?? roles[0];
    http.expectOne(`${base}/admin/roles/${selected.id}`).flush({
      data: { ...selected, permissions: ['home.view'] },
    });
    fixture.detectChanges();
    return { fixture, http };
  }

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('renders the catalog matrix with view and a working role dropdown', () => {
    const { fixture } = render();
    const root: HTMLElement = fixture.nativeElement;
    const head = root.querySelector('.permissions-table__head')?.textContent ?? '';

    expect(root.querySelector('h1')?.textContent).toContain('التحكم في الاذونات');
    expect(root.textContent).toContain('الأدوار');
    expect(root.textContent).toContain('الرئيسية');
    expect(root.textContent).toContain('المنتجات');
    expect(head.indexOf('عرض')).toBeGreaterThanOrEqual(0);
    expect(head.indexOf('عرض')).toBeLessThan(head.indexOf('إضافة'));
    expect(head.indexOf('إضافة')).toBeLessThan(head.indexOf('تعديل'));
    expect(head.indexOf('تعديل')).toBeLessThan(head.indexOf('حذف'));
    expect(root.querySelectorAll('.permissions-table__row').length).toBe(2);
    expect(root.querySelectorAll('p-toggleswitch').length).toBe(5);
    expect(root.querySelector('p-select')).toBeTruthy();
    expect(root.querySelector('.permissions-role__tag')?.textContent).toContain('الدور');
    expect(fixture.componentInstance.selectedId()).toBe('2');
    expect(root.querySelector<HTMLButtonElement>('.permissions-save')?.disabled).toBe(false);
    expect(root.querySelectorAll('p-toggleswitch.p-disabled').length).toBe(0);
  });

  it('toggles grants and saves delete permissions without inventing actions', () => {
    const { fixture, http } = render();

    fixture.componentInstance.setGrant('products', 'delete', true);
    fixture.componentInstance.setGrant('home', 'delete', true);
    expect(fixture.componentInstance.grants()['home']?.['delete']).toBe(true);
    expect(fixture.componentInstance.grants()['products']?.['delete']).toBeUndefined();
    fixture.componentInstance.save();

    const req = http.expectOne(`${base}/admin/roles/2`);
    expect(req.request.method).toBe('PUT');
    const permissions = (req.request.body as { permissions: string[] }).permissions;
    expect(permissions).toContain('home.delete');
    expect(permissions).toContain('home.view');
    expect(permissions).not.toContain('products.delete');
    expect(permissions.some((name) => name.endsWith('.remove'))).toBe(false);
    req.flush({
      data: {
        id: 2,
        name: 'مدير المحتوى',
        is_protected: false,
        users_count: 2,
        permissions,
      },
    });
    fixture.detectChanges();
  });

  it('locks switches for a protected role while keeping save/delete visible', () => {
    const { fixture, http } = render();
    fixture.componentInstance.selectedId.set('1');
    fixture.detectChanges();
    http.expectOne(`${base}/admin/roles/1`).flush({
      data: {
        id: 1,
        name: 'المدير العام',
        is_protected: true,
        users_count: 1,
        permissions: ['home.view', 'home.create', 'home.update', 'home.delete', 'products.view'],
      },
    });
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector<HTMLButtonElement>('.permissions-save')?.disabled).toBe(true);
    expect(root.querySelector<HTMLButtonElement>('.permissions-delete')?.disabled).toBe(true);
    expect(root.querySelectorAll('p-toggleswitch.p-disabled').length).toBeGreaterThan(0);
  });

  it('selects the first non-protected role by default', () => {
    const { fixture } = render([ADMIN_ROLE, CONTENT_ROLE]);
    expect(fixture.componentInstance.selectedId()).toBe('2');
    expect(fixture.componentInstance.locked()).toBe(false);
  });

  it('names the role in the delete confirmation', async () => {
    const { fixture } = render();
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('.permissions-delete')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.body.textContent).toContain('مدير المحتوى');
  });

  it('opens the add-role dialog with catalog module labels', () => {
    const { fixture } = render();
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('.app-add-btn')?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.editorOpen()).toBe(true);
    expect(document.querySelectorAll('.permissions-module-card').length).toBe(2);
    expect(document.body.textContent).toContain('اسم الدور');
    expect(document.body.textContent).toContain('المنتجات');
  });

  it('toasts a safe backend message or localized fallback when role save fails', () => {
    const { fixture } = render();
    const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
    const message = 'Role permissions could not be saved.';
    const update = vi
      .spyOn(TestBed.inject(RolesService), 'update')
      .mockReturnValueOnce(throwError(() => new ApiError(422, message)))
      .mockReturnValueOnce(throwError(() => new ApiError(500, null)));

    fixture.componentInstance.save();
    fixture.detectChanges();
    expect(toast).toHaveBeenCalledWith({ severity: 'error', summary: message });

    toast.mockClear();
    fixture.componentInstance.save();
    fixture.detectChanges();
    expect(toast).toHaveBeenCalledWith({
      severity: 'error',
      summary: TestBed.inject(LanguageService).t('common.error'),
    });
    expect(update).toHaveBeenCalledTimes(2);
  });

  it('shows an error state when the catalog request fails', () => {
    TestBed.configureTestingModule({
      imports: [PermissionsPage],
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
        permissions: [...ROLE_GRANTS],
      }),
    );
    const fixture = TestBed.createComponent(PermissionsPage);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${base}/admin/roles`).flush({ data: [] });
    http
      .expectOne(`${base}/admin/permissions`)
      .flush({ message: 'nope' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('حدث خطأ');
  });
});
