import type { LanguageService } from '../services/language.service';

/** Maps known API display names / aliases onto stable frontend role keys. */
const ROLE_KEY_BY_ALIAS: Readonly<Record<string, string>> = {
  'roles.superadmin': 'roles.superAdmin',
  'roles.editor': 'roles.editor',
  'roles.viewer': 'roles.viewer',
  'المدير العام': 'roles.superAdmin',
  'أدمن عام': 'roles.superAdmin',
  'super admin': 'roles.superAdmin',
  admin: 'roles.superAdmin',
  محرر: 'roles.editor',
  editor: 'roles.editor',
  مشاهد: 'roles.viewer',
  viewer: 'roles.viewer',
};

function resolveRoleKey(role: string): string | null {
  const trimmed = role.trim();
  if (!trimmed) {
    return null;
  }
  return ROLE_KEY_BY_ALIAS[trimmed] ?? ROLE_KEY_BY_ALIAS[trimmed.toLowerCase()] ?? null;
}

export function roleLabel(lang: LanguageService, role: string | null | undefined): string {
  if (!role) {
    return '';
  }
  const trimmed = role.trim();
  if (!trimmed) {
    return '';
  }
  const key = resolveRoleKey(trimmed) ?? (trimmed.startsWith('roles.') ? trimmed : null);
  if (key) {
    return lang.lookup(key, lang.language()) ?? trimmed;
  }
  return lang.lookup(trimmed, lang.language()) ?? trimmed;
}
