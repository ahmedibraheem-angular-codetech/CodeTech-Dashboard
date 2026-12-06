import { apiFailureMessage } from '../../../core/http/api-error';

/** API field names → user editor form control names. */
export const USER_EDITOR_API_FIELDS: Readonly<Record<string, string>> = {
  name: 'name',
  email: 'email',
  phone: 'phone',
  role_id: 'roleId',
  status: 'status',
};

/** Prefer the backend `message`, then the first field error, else `fallback`. */
export function userApiFailureMessage(error: unknown, fallback: string): string {
  return apiFailureMessage(error, fallback);
}
