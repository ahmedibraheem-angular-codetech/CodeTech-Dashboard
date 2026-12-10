import { apiFailureMessage } from '../../../core/http/api-error';

export const USER_EDITOR_API_FIELDS: Readonly<Record<string, string>> = {
  name: 'name',
  name_en: 'nameEn',
  email: 'email',
  phone: 'phone',
  role_id: 'roleId',
  status: 'status',
};

export function userApiFailureMessage(error: unknown, fallback: string): string {
  return apiFailureMessage(error, fallback);
}
