import { inject } from '@angular/core';
import type { CanDeactivateFn } from '@angular/router';

import { AuthService } from '../auth/auth.service';

export interface EditorLeaveCheck {
  canLeave(): boolean | Promise<boolean>;
}

/**
 * Shared "leave without saving?" guard for editor routes.
 *
 * After an API 401 the session is already cleared and the interceptor is sending the user to
 * `/login`; asking then would only trap them on an editor that can no longer save, so the
 * navigation is allowed at once. In every other case the editor decides through `canLeave()`.
 */
export function createEditorLeaveGuard<T extends EditorLeaveCheck>(): CanDeactivateFn<T> {
  return (component) => {
    if (inject(AuthService).sessionExpired()) {
      return true;
    }
    return component ? component.canLeave() : true;
  };
}
