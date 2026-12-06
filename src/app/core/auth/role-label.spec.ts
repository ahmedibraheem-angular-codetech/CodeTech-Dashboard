import { TestBed } from '@angular/core/testing';

import { LanguageService } from '../services/language.service';
import { roleLabel } from './role-label';

describe('roleLabel', () => {
  let lang: LanguageService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    lang = TestBed.inject(LanguageService);
    lang.set('ar');
  });

  it('translates known frontend role keys', () => {
    expect(roleLabel(lang, 'roles.superAdmin')).toBe('أدمن عام');
    expect(roleLabel(lang, 'roles.editor')).toBe('محرر');
  });

  it('maps realistic Arabic API role names into the active UI language', () => {
    expect(roleLabel(lang, 'المدير العام')).toBe('أدمن عام');
    lang.set('en');
    expect(roleLabel(lang, 'المدير العام')).toBe('Super Admin');
  });

  it('maps common English API role aliases', () => {
    lang.set('en');
    expect(roleLabel(lang, 'Admin')).toBe('Super Admin');
    expect(roleLabel(lang, 'Editor')).toBe('Editor');
    lang.set('ar');
    expect(roleLabel(lang, 'Editor')).toBe('محرر');
  });

  it('returns unknown backend display names as-is', () => {
    expect(roleLabel(lang, 'Content manager')).toBe('Content manager');
    lang.set('en');
    expect(roleLabel(lang, 'مشرف مخصص')).toBe('مشرف مخصص');
  });

  it('returns an empty string for missing values', () => {
    expect(roleLabel(lang, null)).toBe('');
    expect(roleLabel(lang, undefined)).toBe('');
    expect(roleLabel(lang, '   ')).toBe('');
  });
});
