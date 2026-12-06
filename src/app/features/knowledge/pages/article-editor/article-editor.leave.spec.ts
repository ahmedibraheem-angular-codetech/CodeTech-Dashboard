import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';

import { ApiError } from '../../../../core/http/api-error';
import { MediaService } from '../../../../core/media/media.service';
import { LanguageService } from '../../../../core/services/language.service';
import { NetworkStatusService } from '../../../../core/services/network-status.service';
import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import type { AppQuill } from '../../../../shared/editor/quill';
import { flushUi } from '../../../../../testing/flush-ui';
import { blankArticle, type Article, type ArticleCategory } from '../../models/knowledge.model';
import { KnowledgeActions } from '../../services/knowledge-actions.service';
import { KnowledgeService } from '../../services/knowledge.service';
import { ArticleEditor } from './article-editor';

type FakeQuill = AppQuill & {
  emitTextChange: (source: string, nextHtml?: string) => void;
};

function fakeQuill(html = '<p></p>'): FakeQuill {
  let handler: ((delta: unknown, old: unknown, source: string) => void) | undefined;
  let currentHtml = html;
  const rootEl = document.createElement('div');
  rootEl.innerHTML = html;
  const container = document.createElement('div');
  return {
    root: rootEl,
    getSelection: () => ({ index: 0, length: 0 }),
    getLength: () => 1,
    getSemanticHTML: () => currentHtml,
    clipboard: { dangerouslyPasteHTML: vi.fn() },
    setSelection: vi.fn(),
    history: { undo: vi.fn(), redo: vi.fn() },
    getModule: () => ({
      container,
      attach: vi.fn(),
      addHandler: vi.fn(),
    }),
    on: (_event, next) => {
      handler = next;
    },
    emitTextChange(source, nextHtml) {
      if (nextHtml !== undefined) {
        currentHtml = nextHtml;
        rootEl.innerHTML = nextHtml;
      }
      handler?.(null, null, source);
    },
  };
}

const CATEGORY: ArticleCategory = {
  id: 'cat-1',
  nameAr: 'تصنيف',
  nameEn: 'Category',
  order: 1,
  published: true,
  articleCount: 1,
  createdAt: '2026-01-01T00:00:00.000000Z',
};

function article(id: string): Article {
  return {
    id,
    code: 'ART-1',
    ...blankArticle(),
    titleAr: 'عنوان',
    titleEn: 'Title',
    categoryId: CATEGORY.id,
    categoryNameAr: CATEGORY.nameAr,
    categoryNameEn: CATEGORY.nameEn,
    authorPhoto: { ar: null, en: null },
    thumbnail: { ar: null, en: null },
    cover: { ar: null, en: null },
    createdAt: '2026-01-01T00:00:00.000000Z',
    updatedAt: '2026-01-01T00:00:00.000000Z',
  };
}

describe('ArticleEditor unsaved changes protection', () => {
  const ask = () => vi.mocked(ConfirmDialog.prototype.ask);

  function beforeUnload(): Event {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event;
  }

  async function render(mode: 'create' | 'edit', id = '', api: Partial<KnowledgeService> = {}) {
    TestBed.configureTestingModule({
      imports: [ArticleEditor],
      providers: [
        MessageService,
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { data: { mode } } },
        },
        {
          provide: KnowledgeService,
          useValue: {
            listCategories: () => of([CATEGORY]),
            get: () => of(article(id || '9')),
            create: (draft: unknown) => of({ ...article('new'), ...(draft as object) }),
            update: (_id: string, draft: unknown) =>
              of({ ...article(id || '9'), ...(draft as object) }),
            ...api,
          },
        },
        {
          provide: MediaService,
          useValue: { upload: () => of(null), uploadEditorImage: () => of(null) },
        },
        {
          provide: KnowledgeActions,
          useValue: {
            confirmDraft: async () => true,
            remove: async () => true,
            toggleFeatured: async () => null,
          },
        },
        {
          provide: NetworkStatusService,
          useValue: { online: signal(true) },
        },
      ],
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    localStorage.setItem('codetech.language', 'ar');
    TestBed.inject(LanguageService).set('ar');
    const fixture = TestBed.createComponent(ArticleEditor);
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    await flushUi(fixture);
    return { fixture, editor: fixture.componentInstance, navigate };
  }

  beforeEach(() => {
    vi.spyOn(ConfirmDialog.prototype, 'ask').mockResolvedValue(true);
  });

  describe('dirty', () => {
    it('is false for a fresh create form', async () => {
      const { editor } = await render('create');
      expect(editor.status()).toBe('ready');
      expect(editor.dirty()).toBe(false);
    });

    it('is false for an article loaded in edit mode', async () => {
      const { editor } = await render('edit', '9');
      expect(editor.status()).toBe('ready');
      expect(editor.dirty()).toBe(false);
    });

    it('stays clean for an untouched edit form after Quill init', async () => {
      const { editor } = await render('edit', '9');
      expect(editor.dirty()).toBe(false);

      const quill = fakeQuill(String(editor.form.controls.contentAr.value || '<p></p>'));
      editor['onEditorInit']({ editor: quill }, 'contentAr');
      quill.emitTextChange('api');

      expect(editor.form.dirty).toBe(false);
      expect(editor.dirty()).toBe(false);
    });

    it('becomes true after a Quill user edit', async () => {
      const { fixture, editor } = await render('create');
      const quill = fakeQuill();
      editor['onEditorInit']({ editor: quill }, 'contentAr');
      expect(editor.dirty()).toBe(false);

      quill.emitTextChange('user', '<p>نص جديد من المحرر</p>');
      editor.form.updateValueAndValidity({ emitEvent: true });
      await flushUi(fixture);

      expect(editor.form.controls.contentAr.value).toBe('<p>نص جديد من المحرر</p>');
      expect(editor.form.controls.contentAr.dirty).toBe(true);
      expect(editor.dirty()).toBe(true);
    });

    it('becomes true after a category-only change', async () => {
      const { editor } = await render('edit', '9');
      expect(editor.dirty()).toBe(false);

      editor.form.controls.categoryId.setValue('cat-other');
      editor.form.controls.categoryId.markAsDirty();
      editor.form.updateValueAndValidity({ emitEvent: true });

      expect(editor.dirty()).toBe(true);
    });

    it('becomes true after an image-only change', async () => {
      const { fixture, editor } = await render('edit', '9');
      expect(editor.dirty()).toBe(false);

      editor.slots.take(
        'cover',
        new File([new Uint8Array([1, 2, 3])], 'cover.png', { type: 'image/png' }),
      );
      await flushUi(fixture);

      expect(editor.dirty()).toBe(true);
    });

    it('becomes true after a real edit in create mode', async () => {
      const { editor } = await render('create');
      editor.form.controls.titleAr.setValue('عنوان جديد');
      editor.form.controls.titleAr.markAsDirty();
      editor.form.updateValueAndValidity({ emitEvent: true });
      expect(editor.dirty()).toBe(true);
    });

    it('becomes true after a real edit in edit mode', async () => {
      const { editor } = await render('edit', '9');
      editor.form.controls.titleAr.setValue('عنوان معدل');
      editor.form.controls.titleAr.markAsDirty();
      editor.form.updateValueAndValidity({ emitEvent: true });
      expect(editor.dirty()).toBe(true);
    });

    it('is false again after a successful save that leaves the page', async () => {
      const { fixture, editor, navigate } = await render('edit', '9');
      editor.form.controls.titleAr.setValue('عنوان معدل');
      editor.form.controls.titleAr.markAsDirty();
      editor.form.updateValueAndValidity({ emitEvent: true });
      expect(editor.dirty()).toBe(true);

      editor.form.controls.categoryId.setValue(CATEGORY.id);
      editor.form.controls.slug.setValue('valid-slug');
      await editor['persist']('draft');
      await flushUi(fixture);

      expect(navigate).toHaveBeenCalledWith(['/knowledge'], {
        state: { highlightedArticleId: '9' },
      });
      expect(editor.dirty()).toBe(false);
      ask().mockClear();
      expect(await editor.canLeave()).toBe(true);
      expect(ask()).not.toHaveBeenCalled();
    });

    it('stays true when the save fails', async () => {
      const { fixture, editor } = await render('edit', '9', {
        update: () => throwError(() => new Error('offline')),
      });
      editor.form.controls.titleAr.setValue('عنوان معدل');
      editor.form.controls.titleAr.markAsDirty();
      editor.form.updateValueAndValidity({ emitEvent: true });
      editor.form.controls.categoryId.setValue(CATEGORY.id);
      editor.form.controls.slug.setValue('valid-slug');

      await editor['persist']('draft');
      await flushUi(fixture);

      expect(editor.saving()).toBe(false);
      expect(editor.dirty()).toBe(true);
    });

    it('toasts a safe backend message on non-validation save failure without clearing dirty', async () => {
      const message = 'Article slug is already taken.';
      const { fixture, editor } = await render('edit', '9', {
        update: () => throwError(() => new ApiError(409, message)),
      });
      const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
      editor.form.controls.titleAr.setValue('عنوان معدل');
      editor.form.controls.titleAr.markAsDirty();
      editor.form.updateValueAndValidity({ emitEvent: true });
      editor.form.controls.categoryId.setValue(CATEGORY.id);
      editor.form.controls.slug.setValue('valid-slug');

      await editor['persist']('draft');
      await flushUi(fixture);

      expect(editor.saving()).toBe(false);
      expect(editor.dirty()).toBe(true);
      expect(toast).toHaveBeenCalledTimes(1);
      expect(toast).toHaveBeenCalledWith({ severity: 'error', summary: message });
    });
  });

  describe('canLeave', () => {
    it('allows leaving without asking when nothing changed on create', async () => {
      const { editor } = await render('create');
      ask().mockClear();
      expect(await editor.canLeave()).toBe(true);
      expect(ask()).not.toHaveBeenCalled();
    });

    it('allows leaving without asking when nothing changed on edit', async () => {
      const { editor } = await render('edit', '9');
      ask().mockClear();
      expect(await editor.canLeave()).toBe(true);
      expect(ask()).not.toHaveBeenCalled();
    });

    it('asks when create has unsaved changes and follows Stay', async () => {
      const { editor } = await render('create');
      editor.form.controls.titleAr.setValue('عنوان جديد');
      editor.form.controls.titleAr.markAsDirty();
      editor.form.updateValueAndValidity({ emitEvent: true });
      ask().mockClear();
      ask().mockResolvedValueOnce(false);

      expect(await editor.canLeave()).toBe(false);
      expect(ask()).toHaveBeenCalledTimes(1);
      expect(ask()).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'مغادرة بدون حفظ؟',
          confirmLabel: 'مغادرة',
          danger: true,
        }),
      );
      expect(editor.dirty()).toBe(true);
    });

    it('asks when edit has unsaved changes and follows Leave', async () => {
      const { editor } = await render('edit', '9');
      editor.form.controls.titleAr.setValue('عنوان معدل');
      editor.form.controls.titleAr.markAsDirty();
      editor.form.updateValueAndValidity({ emitEvent: true });
      ask().mockClear();
      ask().mockResolvedValueOnce(true);

      expect(await editor.canLeave()).toBe(true);
      expect(ask()).toHaveBeenCalledTimes(1);
      expect(editor.dirty()).toBe(true);
    });

    it('does not ask a second time after a successful delete', async () => {
      const { fixture, editor, navigate } = await render('edit', '9');
      editor.form.controls.titleAr.setValue('عنوان معدل');
      editor.form.controls.titleAr.markAsDirty();
      editor.form.updateValueAndValidity({ emitEvent: true });
      ask().mockClear();

      await editor['remove']();
      await flushUi(fixture);

      expect(navigate).toHaveBeenCalledWith(['/knowledge']);
      expect(ask()).toHaveBeenCalledTimes(0);
      ask().mockClear();
      expect(await editor.canLeave()).toBe(true);
      expect(ask()).not.toHaveBeenCalled();
    });
  });

  describe('beforeunload', () => {
    it('does not block when nothing changed', async () => {
      await render('edit', '9');
      expect(beforeUnload().defaultPrevented).toBe(false);
    });

    it('blocks when there are unsaved changes', async () => {
      const { editor } = await render('edit', '9');
      editor.form.controls.titleAr.setValue('عنوان معدل');
      editor.form.controls.titleAr.markAsDirty();
      editor.form.updateValueAndValidity({ emitEvent: true });
      expect(beforeUnload().defaultPrevented).toBe(true);
    });

    it('does not block once the editor is leaving after save', async () => {
      const { fixture, editor, navigate } = await render('edit', '9');
      editor.form.controls.categoryId.setValue(CATEGORY.id);
      editor.form.controls.slug.setValue('valid-slug');
      editor.form.controls.titleAr.setValue('عنوان معدل');
      editor.form.controls.titleAr.markAsDirty();
      editor.form.updateValueAndValidity({ emitEvent: true });

      await editor['persist']('draft');
      await flushUi(fixture);
      expect(navigate).toHaveBeenCalled();

      editor.form.controls.titleAr.setValue('تعديل بعد الحفظ');
      editor.form.controls.titleAr.markAsDirty();
      editor.form.updateValueAndValidity({ emitEvent: true });
      expect(editor.dirty()).toBe(true);
      expect(beforeUnload().defaultPrevented).toBe(false);
    });
  });

  describe('when navigation after leaving does not happen', () => {
    it('guards again after a save whose navigation was cancelled', async () => {
      const { fixture, editor } = await render('edit', '9');
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(false);
      editor.form.controls.categoryId.setValue(CATEGORY.id);
      editor.form.controls.slug.setValue('valid-slug');
      editor.form.controls.titleAr.setValue('عنوان معدل');
      editor.form.controls.titleAr.markAsDirty();
      editor.form.updateValueAndValidity({ emitEvent: true });

      await editor['persist']('draft');
      await flushUi(fixture);
      expect(navigate).toHaveBeenCalled();

      editor.form.controls.titleAr.setValue('تعديل بعد الحفظ');
      editor.form.controls.titleAr.markAsDirty();
      editor.form.updateValueAndValidity({ emitEvent: true });
      ask().mockClear();
      expect(beforeUnload().defaultPrevented).toBe(true);
      expect(await editor.canLeave()).toBe(true);
      expect(ask()).toHaveBeenCalledTimes(1);
    });
  });
});
