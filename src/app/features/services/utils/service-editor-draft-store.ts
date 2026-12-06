import type { AppLanguage } from '../../../core/i18n/language';
import type { Service } from '../models/service.model';

export type ServiceEditorDraftMode = 'create' | 'edit';

export interface ServiceEditorDraftScope {
  userKey: string;
  mode: ServiceEditorDraftMode;
  recordId: string;
}

export interface ServiceEditorDraftRecord {
  version: 1;
  savedAt: string;
  userKey: string;
  mode: ServiceEditorDraftMode;
  recordId: string;
  /** Pristine server/blank snapshot when the unsaved draft was last written. */
  base: Service;
  draft: Service;
  step: number;
  locale: AppLanguage;
}

const PREFIX = 'codetech.service-editor.draft.v1';

export function serviceEditorDraftStorageKey(scope: ServiceEditorDraftScope): string {
  const user = encodeURIComponent(scope.userKey.trim().toLowerCase());
  const record = scope.mode === 'create' ? 'new' : scope.recordId.trim() || 'new';
  return `${PREFIX}:${user}:${scope.mode}:${record}`;
}

export function sameServiceSnapshot(left: Service, right: Service): boolean {
  try {
    return JSON.stringify(left) === JSON.stringify(right);
  } catch {
    return false;
  }
}

export function readServiceEditorDraft(scope: ServiceEditorDraftScope): ServiceEditorDraftRecord | null {
  if (!scope.userKey.trim()) {
    return null;
  }
  let raw: string | null;
  try {
    raw = sessionStorage.getItem(serviceEditorDraftStorageKey(scope));
  } catch {
    return null;
  }
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isDraftRecord(parsed)) {
      clearServiceEditorDraft(scope);
      return null;
    }
    if (
      parsed.userKey.trim().toLowerCase() !== scope.userKey.trim().toLowerCase() ||
      parsed.mode !== scope.mode ||
      normalizeRecordId(parsed.mode, parsed.recordId) !== normalizeRecordId(scope.mode, scope.recordId)
    ) {
      clearServiceEditorDraft(scope);
      return null;
    }
    return parsed;
  } catch {
    clearServiceEditorDraft(scope);
    return null;
  }
}

export function writeServiceEditorDraft(
  scope: ServiceEditorDraftScope,
  payload: Omit<ServiceEditorDraftRecord, 'version' | 'savedAt' | 'userKey' | 'mode' | 'recordId'>,
): boolean {
  if (!scope.userKey.trim()) {
    return false;
  }
  const record: ServiceEditorDraftRecord = {
    version: 1,
    savedAt: new Date().toISOString(),
    userKey: scope.userKey.trim(),
    mode: scope.mode,
    recordId: normalizeRecordId(scope.mode, scope.recordId),
    base: payload.base,
    draft: payload.draft,
    step: payload.step,
    locale: payload.locale,
  };
  try {
    sessionStorage.setItem(serviceEditorDraftStorageKey(scope), JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

export function clearServiceEditorDraft(scope: ServiceEditorDraftScope): void {
  if (!scope.userKey.trim()) {
    return;
  }
  try {
    sessionStorage.removeItem(serviceEditorDraftStorageKey(scope));
  } catch {
    // Ignore private-mode / quota failures.
  }
}

function normalizeRecordId(mode: ServiceEditorDraftMode, recordId: string): string {
  return mode === 'create' ? 'new' : recordId.trim() || 'new';
}

function isDraftRecord(value: unknown): value is ServiceEditorDraftRecord {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const record = value as Partial<ServiceEditorDraftRecord>;
  return (
    record.version === 1 &&
    typeof record.savedAt === 'string' &&
    typeof record.userKey === 'string' &&
    (record.mode === 'create' || record.mode === 'edit') &&
    typeof record.recordId === 'string' &&
    !!record.base &&
    typeof record.base === 'object' &&
    !!record.draft &&
    typeof record.draft === 'object' &&
    typeof record.step === 'number' &&
    (record.locale === 'ar' || record.locale === 'en')
  );
}
