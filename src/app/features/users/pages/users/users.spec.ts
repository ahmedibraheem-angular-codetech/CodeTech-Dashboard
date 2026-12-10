import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { authSession } from '../../../../core/auth/auth-session.fixture';
import { AuthService } from '../../../../core/auth/auth.service';
import { ApiError } from '../../../../core/http/api-error';
import { LanguageService } from '../../../../core/services/language.service';
import { NetworkStatusService } from '../../../../core/services/network-status.service';
import { flushDelay, flushUi } from '../../../../../testing/flush-ui';
import type { User, UserStats } from '../../models/user.model';
import { UsersService } from '../../services/users.service';
import { UsersPage } from './users';

const USER: User = {
  id: '4',
  code: 'USE-00004',
  name: 'نورة القحطاني',
  nameEn: null,
  email: 'noura@example.test',
  phone: '0551111004',
  role: { id: 2, name: 'Editor', isProtected: false },
  status: 'active',
  statusRaw: 'active',
  avatarUrl: null,
  avatarUuid: null,
  blockedReason: null,
  blockedAt: null,
  lastActivityAt: '2026-10-29T10:12:00.000000Z',
  createdAt: '2025-01-09T08:00:00.000000Z',
};

const STATS: UserStats = {
  total: { value: 1, previous: null, changePct: null },
  active: { value: 1, previous: null, changePct: null },
  inactive: { value: 0, previous: null, changePct: null },
  blocked: { value: 0, previous: null, changePct: null },
};

describe('UsersPage', () => {
  async function render(api: Partial<UsersService> = {}) {
    TestBed.configureTestingModule({
      imports: [UsersPage],
      providers: [
        provideRouter([]),
        MessageService,
        {
          provide: UsersService,
          useValue: {
            list: () => of({ items: [USER], total: 1 }),
            stats: () => of(STATS),
            roles: () => of([{ id: 2, name: 'Editor', isProtected: false }]),
            exportCsv: () => of(new Blob(['id'])),
            ...api,
          },
        },
        {
          provide: NetworkStatusService,
          useValue: { online: signal(true) },
        },
      ],
    });
    TestBed.inject(AuthService).session.set(
      authSession({
        token: 't',
        email: 'admin@example.test',
        name: 'Admin',
        profileLoaded: true,
        permissions: ['users.view', 'users.create', 'users.update', 'users.delete'],
      }),
    );
    localStorage.setItem('codetech.language', 'ar');
    const fixture = TestBed.createComponent(UsersPage);
    fixture.detectChanges();
    await flushDelay(220);
    await flushUi(fixture);
    return fixture;
  }

  it('loads users, roles, and stats into the ready state', async () => {
    const fixture = await render();
    const page = fixture.componentInstance;
    expect(page.state()).toBe('ready');
    expect(page.rows()).toEqual([USER]);
    expect(page.total()).toBe(1);
    expect(page.roles()).toHaveLength(1);
    expect(page.stats()?.total.value).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('نورة القحطاني');
  });

  it('shows the comparison caption only for cards whose stat has a change percentage', async () => {
    const fixture = await render({
      stats: () => of({ ...STATS, total: { value: 4, previous: 2, changePct: 100 } }),
    });
    const cards = fixture.componentInstance.cards();
    expect(cards[0]).toMatchObject({ trend: 100, trendDirection: 'up' });
    expect(cards[0].caption).not.toBe('');
    expect(cards[1].trend).toBeUndefined();
    expect(cards[1].caption).toBe('');
  });

  it('maps a list failure to the error state while online', async () => {
    const fixture = await render({
      list: () => throwError(() => new Error('boom')),
    });
    expect(fixture.componentInstance.state()).toBe('error');
  });

  it('localizes known Arabic API role names in the table and filters by UI language', async () => {
    const arabicRoleUser: User = {
      ...USER,
      role: { id: 1, name: 'المدير العام', isProtected: true },
    };
    const fixture = await render({
      list: () => of({ items: [arabicRoleUser], total: 1 }),
      roles: () => of([{ id: 1, name: 'المدير العام', isProtected: true }]),
    });
    const page = fixture.componentInstance;
    const lang = TestBed.inject(LanguageService);

    lang.set('en');
    await flushUi(fixture);
    expect(page.tableRows()[0]?.role.label).toBe('Super Admin');
    expect(page.roleOptions().some((option) => option.label === 'Super Admin')).toBe(true);

    lang.set('ar');
    await flushUi(fixture);
    expect(page.tableRows()[0]?.role.label).toBe('أدمن عام');
    expect(page.roleOptions().some((option) => option.label === 'أدمن عام')).toBe(true);
  });

  it('toasts the backend validation message when create fails', async () => {
    const message = 'قيمة حقل البريد الإلكتروني مُستخدمة من قبل.';
    const fixture = await render({
      create: () =>
        throwError(
          () =>
            new ApiError(422, message, {
              email: [message],
            }),
        ),
    });
    const page = fixture.componentInstance;
    const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
    page.openCreate();
    await flushUi(fixture);
    page.form.setValue({
      name: 'سارة',
      nameEn: '',
      email: 'noura@example.test',
      phone: '',
      roleId: 2,
      status: 'active',
    });
    page.save();
    await flushUi(fixture);
    expect(toast).toHaveBeenCalledWith({ severity: 'error', summary: message });
    expect(page.form.controls.email.hasError('server')).toBe(true);
    expect(page.form.controls.email.getError('server')).toBe(message);
  });

  it('prefills the English name from name_en and sends both names on save', async () => {
    const bilingual: User = { ...USER, nameEn: 'Noura' };
    const fixture = await render({
      list: () => of({ items: [bilingual], total: 1 }),
      update: () => of(bilingual),
    });
    const page = fixture.componentInstance;
    const spy = vi.spyOn(TestBed.inject(UsersService), 'update');

    page.openEdit(bilingual);
    await flushUi(fixture);
    expect(page.form.controls.name.value).toBe('نورة القحطاني');
    expect(page.form.controls.nameEn.value).toBe('Noura');

    page.save();
    await flushUi(fixture);
    const draft = spy.mock.calls[0]?.[1];
    expect(draft?.name).toBe('نورة القحطاني');
    expect(draft?.nameEn).toBe('Noura');
  });

  it('keeps the English name in its own draft field when the Arabic one is empty', async () => {
    const fixture = await render({ create: () => of(USER) });
    const page = fixture.componentInstance;
    const spy = vi.spyOn(TestBed.inject(UsersService), 'create');

    page.openCreate();
    await flushUi(fixture);
    page.form.setValue({
      name: '  ',
      nameEn: ' Sara ',
      email: 'sara@example.test',
      phone: '',
      roleId: 2,
      status: 'active',
    });
    page.save();
    await flushUi(fixture);

    const draft = spy.mock.calls[0]?.[0];
    expect(draft?.name).toBe('');
    expect(draft?.nameEn).toBe('Sara');
  });

  it('rejects an email without a dotted domain', async () => {
    const fixture = await render();
    const page = fixture.componentInstance;
    page.openCreate();
    await flushUi(fixture);

    const control = page.form.controls.email;
    control.setValue('sara@example');
    expect(control.hasError('pattern')).toBe(true);
    control.setValue('sara@example.com');
    expect(control.valid).toBe(true);
  });

  it('blocks the save when both name fields are empty', async () => {
    const fixture = await render({ create: () => of(USER) });
    const page = fixture.componentInstance;
    const spy = vi.spyOn(TestBed.inject(UsersService), 'create');

    page.openCreate();
    await flushUi(fixture);
    page.form.setValue({
      name: '',
      nameEn: '',
      email: 'sara@example.test',
      phone: '',
      roleId: 2,
      status: 'active',
    });
    page.save();
    await flushUi(fixture);

    expect(spy).not.toHaveBeenCalled();
    expect(page.form.controls.name.hasError('required')).toBe(true);
    expect(page.form.controls.nameEn.hasError('required')).toBe(true);
  });


});
