import { isApiError } from '../../../core/http/api-error';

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
  if (!isApiError(error)) {
    return fallback;
  }
  if (error.serverMessage?.trim()) {
    return error.serverMessage;
  }
  for (const messages of Object.values(error.fieldErrors)) {
    if (messages[0]?.trim()) {
      return messages[0];
    }
  }
  return fallback;
}
