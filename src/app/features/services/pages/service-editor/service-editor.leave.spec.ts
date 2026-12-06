import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';

import { SERVICE_STEPS } from '../../models/service.model';
import { ServicesService } from '../../services/services.service';
import {
  enterName,
  inputEvent,
  installServiceEditorTestHooks,
  renderServiceEditor as render,
  seedService as seed,
  settle,
  switchLocale,
} from '../../testing/service-editor.harness';

describe('ServiceEditor unsaved changes protection', () => {
  installServiceEditorTestHooks();

  const ask = () => vi.mocked(ConfirmDialog.prototype.ask);

  function beforeUnload(): Event {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event;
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

    it('is false for a service loaded in edit mode', async () => {
      const { editor } = await render('edit', 'web-development');

      expect(editor.status()).toBe('ready');
      expect(editor.draft().id).toBe('web-development');
      expect(editor.dirty()).toBe(false);
    });

    it('stays false while moving through steps and switching locales', async () => {
      const { fixture, editor, root } = await render('edit', 'web-development');

      for (let index = 0; index < SERVICE_STEPS.length; index += 1) {
        editor.select(index);
        await settle(fixture);
        expect(editor.dirty()).toBe(false);
      }
      switchLocale(root, 'English');
      await settle(fixture);
      expect(editor.locale()).toBe('en');
      expect(editor.dirty()).toBe(false);
      switchLocale(root, 'عربي');
      await settle(fixture);
      expect(editor.dirty()).toBe(false);
    });

    it('becomes true after a real edit in edit mode', async () => {
      const { fixture, editor, root } = await render('edit', 'web-development');
      enterName(root, 'اسم معدل');
      fixture.detectChanges();
      expect(editor.dirty()).toBe(true);
    });

    it('becomes true after a real edit in create mode', async () => {
      const { fixture, editor, root } = await render('create');
      enterName(root, 'خدمة جديدة');
      fixture.detectChanges();
      expect(editor.dirty()).toBe(true);
    });

    it('is false again after a successful save that stays on the page', async () => {
      const { fixture, editor, navigate } = await render('edit', 'cyber-security');
      editor.setField('name', inputEvent('اسم معدل'));
      expect(editor.dirty()).toBe(true);

      editor.updatePublished(true);
      await settle(fixture);

      expect(navigate).not.toHaveBeenCalled();
      expect(editor.draft().published).toBe(true);
      expect(editor.dirty()).toBe(false);
    });

    it('stays true when the save fails', async () => {
      const save = vi.fn(() => throwError(() => new Error('offline')));
      const { fixture, editor } = await render('edit', 'mobile-apps', {
        services: { get: () => of(seed('mobile-apps')), save },
      });
      editor.setField('name', inputEvent('اسم معدل'));
      expect(editor.dirty()).toBe(true);

      editor.saveDraft();
      await settle(fixture);

      expect(save).toHaveBeenCalledTimes(1);
      expect(editor.saving()).toBe(false);
      expect(editor.dirty()).toBe(true);
      expect(editor.draft().name.ar).toBe('اسم معدل');
    });

    it('clears dirty after retry restores the loaded service', async () => {
      const { fixture, editor } = await render('edit', 'web-development');
      const originalName = editor.draft().name.ar;
      editor.setField('name', inputEvent('اسم معدل'));
      expect(editor.dirty()).toBe(true);

      editor.retry();
      await settle(fixture);

      expect(editor.draft().name.ar).toBe(originalName);
      expect(editor.dirty()).toBe(false);
    });
  });

  describe('canLeave', () => {
    it('allows leaving without asking when nothing changed', async () => {
      const { editor } = await render('edit', 'web-development');
      ask().mockClear();

      expect(await editor.canLeave()).toBe(true);
      expect(ask()).not.toHaveBeenCalled();
    });

    it('asks when there are unsaved changes and follows the answer', async () => {
      const { editor, root, fixture } = await render('edit', 'web-development');
      enterName(root, 'اسم معدل');
      fixture.detectChanges();
      ask().mockClear();

      ask().mockResolvedValueOnce(true);
      expect(await editor.canLeave()).toBe(true);
      ask().mockResolvedValueOnce(false);
      expect(await editor.canLeave()).toBe(false);

      expect(ask()).toHaveBeenCalledTimes(2);
      expect(ask()).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'مغادرة بدون حفظ؟',
          confirmLabel: 'مغادرة',
          danger: true,
        }),
      );
      expect(editor.dirty()).toBe(true);
    });

    it('does not ask once the editor is leaving after a save', async () => {
      const { fixture, editor, root, navigate } = await render('edit', 'web-development');
      enterName(root, 'اسم معدل');
      fixture.detectChanges();

      editor.finish();
      await settle(fixture);
      expect(navigate).toHaveBeenCalledWith(['/services']);
      ask().mockClear();

      editor.setField('name', inputEvent('تعديل بعد الحفظ'));
      expect(editor.dirty()).toBe(true);
      expect(await editor.canLeave()).toBe(true);
      expect(ask()).not.toHaveBeenCalled();
    });

    it('does not ask a second time after the delete confirmation', async () => {
      const { fixture, editor, navigate } = await render('edit', 'web-development');
      editor.setField('name', inputEvent('اسم معدل'));
      ask().mockClear();

      await editor.remove();
      await settle(fixture);

      expect(navigate).toHaveBeenCalledWith(['/services']);
      expect(ask()).toHaveBeenCalledTimes(1);
      expect(ask()).toHaveBeenCalledWith(expect.objectContaining({ title: 'حذف الخدمة' }));
      expect(await editor.canLeave()).toBe(true);
      expect(ask()).toHaveBeenCalledTimes(1);
    });

    it('leaves the question to the guard when the back button leaves the first create step', async () => {
      const { fixture, editor, root, navigate } = await render('create');
      enterName(root, 'خدمة جديدة');
      fixture.detectChanges();
      ask().mockClear();

      editor.previous();
      await settle(fixture);

      expect(navigate).toHaveBeenCalledWith(['/services']);
      expect(ask()).not.toHaveBeenCalled();
      expect(await editor.canLeave()).toBe(true);
      expect(ask()).toHaveBeenCalledTimes(1);
    });
  });

  describe('beforeunload', () => {
    it('does not block when nothing changed', async () => {
      await render('edit', 'web-development');

      expect(beforeUnload().defaultPrevented).toBe(false);
    });

    it('blocks when there are unsaved changes', async () => {
      const { fixture, root } = await render('edit', 'web-development');
      enterName(root, 'اسم معدل');
      fixture.detectChanges();

      expect(beforeUnload().defaultPrevented).toBe(true);
    });

    it('does not block once the editor is leaving', async () => {
      const { fixture, editor, root, navigate } = await render('edit', 'web-development');
      editor.finish();
      await settle(fixture);
      expect(navigate).toHaveBeenCalledWith(['/services']);

      enterName(root, 'تعديل بعد الحفظ');
      fixture.detectChanges();
      expect(editor.dirty()).toBe(true);
      expect(beforeUnload().defaultPrevented).toBe(false);
    });
  });

  describe('when the navigation after leaving does not happen', () => {
    it('guards again after a save whose navigation was cancelled', async () => {
      const { fixture, editor, root } = await render('edit', 'web-development');
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(false);

      editor.finish();
      await settle(fixture);
      expect(navigate).toHaveBeenCalledWith(['/services']);

      enterName(root, 'تعديل بعد الحفظ');
      fixture.detectChanges();
      ask().mockClear();
      expect(beforeUnload().defaultPrevented).toBe(true);
      expect(await editor.canLeave()).toBe(true);
      expect(ask()).toHaveBeenCalledTimes(1);
    });

    it('guards again after a delete whose navigation was cancelled', async () => {
      const { fixture, editor } = await render('edit', 'web-development');
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(false);
      editor.setField('name', inputEvent('اسم معدل'));
      ask().mockClear();

      await editor.remove();
      await settle(fixture);
      expect(navigate).toHaveBeenCalledWith(['/services']);
      expect(ask()).toHaveBeenCalledTimes(1);

      ask().mockClear();
      expect(beforeUnload().defaultPrevented).toBe(true);
      expect(await editor.canLeave()).toBe(true);
      expect(ask()).toHaveBeenCalledTimes(1);
    });
  });

  describe('failed delete', () => {
    it('keeps dirty state and leave protection when delete fails', async () => {
      const { fixture, editor, navigate } = await render('edit', 'web-development');
      const api = TestBed.inject(ServicesService);
      vi.spyOn(api, 'remove').mockReturnValue(throwError(() => new Error('offline')));
      editor.setField('name', inputEvent('اسم معدل'));
      ask().mockClear();

      await editor.remove();
      await settle(fixture);

      expect(navigate).not.toHaveBeenCalled();
      expect(editor.dirty()).toBe(true);
      expect(beforeUnload().defaultPrevented).toBe(true);
      expect(await editor.canLeave()).toBe(true);
      expect(ask()).toHaveBeenCalledTimes(2);
    });
  });
});
