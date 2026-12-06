import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { Component } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';

import { authSession } from '../../../../core/auth/auth-session.fixture';
import { AuthService } from '../../../../core/auth/auth.service';
import { API_LATENCY_MS } from '../../../../core/config/latency';
import { LanguageService } from '../../../../core/services/language.service';
import { ProjectsMemoryService } from '../../../projects/testing/projects.memory';
import { ProjectsService } from '../../../projects/services/projects.service';
import type { Service } from '../../models/service.model';
import { ServicesMemoryService } from '../../testing/services.memory';
import { ServicesService } from '../../services/services.service';
import {
  clearServiceEditorDraft,
  readServiceEditorDraft,
  writeServiceEditorDraft,
} from '../../utils/service-editor-draft-store';
import {
  inputEvent,
  installServiceEditorTestHooks,
  seedService as seed,
  settle,
} from '../../testing/service-editor.harness';
import { ServiceEditor } from './service-editor';

@Component({ template: '' })
class RouteStub {}

describe('ServiceEditor draft recovery', () => {
  installServiceEditorTestHooks();

  const userKey = 'admin@codetech.test';
  const ask = () => vi.mocked(ConfirmDialog.prototype.ask);

  async function renderAuthed(
    mode: 'create' | 'edit',
    id = '',
    api?: Pick<ServicesService, 'get' | 'save' | 'remove'>,
  ): Promise<{ fixture: ComponentFixture<ServiceEditor>; editor: ServiceEditor }> {
    TestBed.configureTestingModule({
      imports: [ServiceEditor],
      providers: [
        MessageService,
        { provide: API_LATENCY_MS, useValue: 0 },
        { provide: ServicesService, useClass: ServicesMemoryService },
        { provide: ProjectsService, useClass: ProjectsMemoryService },
        provideRouter([{ path: 'services', component: RouteStub }]),
        {
          provide: ActivatedRoute,
          useValue: { data: of({ mode }), snapshot: { data: { mode } } },
        },
      ],
    });
    if (api) {
      TestBed.overrideProvider(ServicesService, { useValue: api });
    }
    localStorage.setItem('codetech.language', 'ar');
    TestBed.inject(LanguageService).set('ar');
    TestBed.inject(AuthService).session.set(
      authSession({
        token: 't',
        email: userKey,
        name: 'Admin',
        profileLoaded: true,
        permissions: ['services.view', 'services.create', 'services.update', 'services.delete'],
      }),
    );
    const fixture = TestBed.createComponent(ServiceEditor);
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    await settle(fixture);
    return { fixture, editor: fixture.componentInstance };
  }

  function draftFor(base: Service, nameAr: string): Service {
    return { ...base, name: { ...base.name, ar: nameAr } };
  }

  function beforeUnload(): Event {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event;
  }

  beforeEach(() => {
    sessionStorage.clear();
    vi.spyOn(ConfirmDialog.prototype, 'ask').mockResolvedValue(true);
  });

  it('saves a draft after editing', async () => {
    const { fixture, editor } = await renderAuthed('edit', 'web-development');
    editor.setField('name', inputEvent('اسم معدل'));
    fixture.detectChanges();
    await settle(fixture);

    expect(
      readServiceEditorDraft({ userKey, mode: 'edit', recordId: 'web-development' })?.draft.name.ar,
    ).toBe('اسم معدل');
  });

  it('recovers the correct draft after a simulated refresh when the user restores it', async () => {
    const base = seed('web-development');
    writeServiceEditorDraft(
      { userKey, mode: 'edit', recordId: 'web-development' },
      { base, draft: draftFor(base, 'اسم مستعاد'), step: 2, locale: 'en' },
    );
    ask().mockImplementation(async (options) => options.title === 'تم العثور على تعديلات غير محفوظة');

    const { editor } = await renderAuthed('edit', 'web-development');

    expect(ask()).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'تم العثور على تعديلات غير محفوظة',
        confirmLabel: 'استعادة المسودة',
        cancelLabel: 'تجاهل المسودة',
        neutral: true,
      }),
    );
    expect(editor.draft().name.ar).toBe('اسم مستعاد');
    expect(editor.step()).toBe(2);
    expect(editor.locale()).toBe('en');
    expect(editor.dirty()).toBe(true);
    expect(beforeUnload().defaultPrevented).toBe(true);
  });

  it('never restores a draft from another service id', async () => {
    const other = seed('mobile-apps');
    writeServiceEditorDraft(
      { userKey, mode: 'edit', recordId: 'mobile-apps' },
      { base: other, draft: draftFor(other, 'خطأ'), step: 0, locale: 'ar' },
    );

    const { editor } = await renderAuthed('edit', 'web-development');

    expect(editor.draft().name.ar).toBe(seed('web-development').name.ar);
    expect(ask()).not.toHaveBeenCalledWith(
      expect.objectContaining({ title: 'تم العثور على تعديلات غير محفوظة' }),
    );
  });

  it('does not silently apply a draft over newer server data', async () => {
    const base = seed('web-development');
    writeServiceEditorDraft(
      { userKey, mode: 'edit', recordId: 'web-development' },
      {
        base: draftFor(base, 'نسخة أقدم'),
        draft: draftFor(base, 'مسودة'),
        step: 0,
        locale: 'ar',
      },
    );

    const { editor } = await renderAuthed('edit', 'web-development');

    expect(editor.draft().name.ar).toBe(base.name.ar);
    expect(editor.dirty()).toBe(false);
    expect(
      readServiceEditorDraft({ userKey, mode: 'edit', recordId: 'web-development' }),
    ).toBeNull();
    expect(ask()).not.toHaveBeenCalledWith(
      expect.objectContaining({ title: 'تم العثور على تعديلات غير محفوظة' }),
    );
  });

  it('lets the user discard a recoverable draft', async () => {
    const base = seed('cyber-security');
    writeServiceEditorDraft(
      { userKey, mode: 'edit', recordId: 'cyber-security' },
      { base, draft: draftFor(base, 'مسودة'), step: 0, locale: 'ar' },
    );
    ask().mockResolvedValue(false);

    const { editor } = await renderAuthed('edit', 'cyber-security');

    expect(editor.draft().name.ar).toBe(base.name.ar);
    expect(editor.dirty()).toBe(false);
    expect(
      readServiceEditorDraft({ userKey, mode: 'edit', recordId: 'cyber-security' }),
    ).toBeNull();
  });

  it('clears the draft after a successful save', async () => {
    const { fixture, editor } = await renderAuthed('edit', 'cyber-security');
    editor.setField('name', inputEvent('قبل الحفظ'));
    fixture.detectChanges();
    await settle(fixture);
    expect(
      readServiceEditorDraft({ userKey, mode: 'edit', recordId: 'cyber-security' }),
    ).not.toBeNull();

    editor.updatePublished(true);
    await settle(fixture);

    expect(
      readServiceEditorDraft({ userKey, mode: 'edit', recordId: 'cyber-security' }),
    ).toBeNull();
    expect(editor.dirty()).toBe(false);
  });

  it('clears the draft after a successful delete', async () => {
    const { fixture, editor } = await renderAuthed('edit', 'web-development');
    editor.setField('name', inputEvent('سيحذف'));
    fixture.detectChanges();
    await settle(fixture);
    ask().mockResolvedValueOnce(true);

    await editor.remove();
    await settle(fixture);

    expect(
      readServiceEditorDraft({ userKey, mode: 'edit', recordId: 'web-development' }),
    ).toBeNull();
  });

  it('clears the draft when leave is confirmed and keeps the leave guard working', async () => {
    const { fixture, editor } = await renderAuthed('edit', 'ui-ux-design');
    editor.setField('name', inputEvent('سيغادر'));
    fixture.detectChanges();
    await settle(fixture);

    ask().mockResolvedValueOnce(false);
    expect(await editor.canLeave()).toBe(false);
    expect(
      readServiceEditorDraft({ userKey, mode: 'edit', recordId: 'ui-ux-design' }),
    ).not.toBeNull();
    expect(beforeUnload().defaultPrevented).toBe(true);

    ask().mockResolvedValueOnce(true);
    expect(await editor.canLeave()).toBe(true);
    expect(
      readServiceEditorDraft({ userKey, mode: 'edit', recordId: 'ui-ux-design' }),
    ).toBeNull();
  });

  it('does not create a draft while the editor is clean', async () => {
    const { editor } = await renderAuthed('edit', 'web-development');
    expect(editor.dirty()).toBe(false);
    expect(
      readServiceEditorDraft({ userKey, mode: 'edit', recordId: 'web-development' }),
    ).toBeNull();
  });

  it('preserves the draft when save fails', async () => {
    const { fixture, editor } = await renderAuthed('edit', 'mobile-apps', {
      get: () => of(seed('mobile-apps')),
      save: () => throwError(() => new Error('offline')),
      remove: () => throwError(() => new Error('offline')),
    });
    editor.setField('name', inputEvent('فشل الحفظ'));
    fixture.detectChanges();
    await settle(fixture);

    editor.saveDraft();
    await settle(fixture);

    expect(
      readServiceEditorDraft({ userKey, mode: 'edit', recordId: 'mobile-apps' })?.draft.name.ar,
    ).toBe('فشل الحفظ');
    expect(editor.dirty()).toBe(true);
  });

  it('ignores drafts for another user', async () => {
    const base = seed('web-development');
    writeServiceEditorDraft(
      { userKey: 'other@codetech.test', mode: 'edit', recordId: 'web-development' },
      { base, draft: draftFor(base, 'آخر'), step: 0, locale: 'ar' },
    );

    const { editor } = await renderAuthed('edit', 'web-development');

    expect(editor.draft().name.ar).toBe(base.name.ar);
    clearServiceEditorDraft({
      userKey: 'other@codetech.test',
      mode: 'edit',
      recordId: 'web-development',
    });
  });

  it('handles invalid stored JSON without crashing', async () => {
    sessionStorage.setItem(
      'codetech.service-editor.draft.v1:admin%40codetech.test:edit:web-development',
      '{broken',
    );
    const { editor } = await renderAuthed('edit', 'web-development');
    expect(editor.status()).toBe('ready');
    expect(editor.draft().id).toBe('web-development');
  });
});
