import { inject } from '@angular/core';
import type { CanDeactivateFn } from '@angular/router';

import { AuthService } from '../auth/auth.service';

export interface EditorLeaveCheck {
  canLeave(): boolean | Promise<boolean>;
}

export function createEditorLeaveGuard<T extends EditorLeaveCheck>(): CanDeactivateFn<T> {
  return (component) => {
    if (inject(AuthService).sessionExpired()) {
      return true;
    }
    return component ? component.canLeave() : true;
  };
}
