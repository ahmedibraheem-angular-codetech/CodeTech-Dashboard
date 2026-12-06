import { blankService, localeText } from '../models/service.model';
import {
  clearServiceEditorDraft,
  readServiceEditorDraft,
  sameServiceSnapshot,
  serviceEditorDraftStorageKey,
  writeServiceEditorDraft,
} from './service-editor-draft-store';

describe('service-editor-draft-store', () => {
  const scope = { userKey: 'admin@codetech.test', mode: 'edit' as const, recordId: 'web-development' };

  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  it('builds a scoped storage key', () => {
    expect(serviceEditorDraftStorageKey(scope)).toContain('codetech.service-editor.draft.v1');
    expect(serviceEditorDraftStorageKey(scope)).toContain('edit');
    expect(serviceEditorDraftStorageKey(scope)).toContain('web-development');
    expect(
      serviceEditorDraftStorageKey({ userKey: 'Admin@CodeTech.Test', mode: 'create', recordId: '' }),
    ).toContain(':create:new');
  });

  it('writes and reads a draft for the same scope', () => {
    const base = blankService();
    const draft = { ...blankService(), name: localeText('معدل', 'Edited') };
    expect(writeServiceEditorDraft(scope, { base, draft, step: 2, locale: 'en' })).toBe(true);

    const stored = readServiceEditorDraft(scope);
    expect(stored?.draft.name.ar).toBe('معدل');
    expect(stored?.step).toBe(2);
    expect(stored?.locale).toBe('en');
    expect(sameServiceSnapshot(stored!.base, base)).toBe(true);
  });

  it('does not restore a draft from another service id', () => {
    const base = blankService();
    writeServiceEditorDraft(scope, {
      base,
      draft: { ...base, name: localeText('أ', 'A') },
      step: 0,
      locale: 'ar',
    });

    expect(
      readServiceEditorDraft({ ...scope, recordId: 'mobile-apps' }),
    ).toBeNull();
  });

  it('clears invalid JSON safely', () => {
    sessionStorage.setItem(serviceEditorDraftStorageKey(scope), '{not-json');
    expect(readServiceEditorDraft(scope)).toBeNull();
    expect(sessionStorage.getItem(serviceEditorDraftStorageKey(scope))).toBeNull();
  });

  it('survives storage write failures without throwing', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(
      writeServiceEditorDraft(scope, {
        base: blankService(),
        draft: blankService(),
        step: 0,
        locale: 'ar',
      }),
    ).toBe(false);
    setItem.mockRestore();
  });

  it('clears a stored draft', () => {
    writeServiceEditorDraft(scope, {
      base: blankService(),
      draft: blankService(),
      step: 0,
      locale: 'ar',
    });
    clearServiceEditorDraft(scope);
    expect(readServiceEditorDraft(scope)).toBeNull();
  });
});
