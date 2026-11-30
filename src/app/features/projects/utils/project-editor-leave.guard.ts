import type { CanDeactivateFn } from '@angular/router';

export interface LeaveCheck {
  canLeave(): boolean | Promise<boolean>;
}

export const projectEditorLeaveGuard: CanDeactivateFn<LeaveCheck> = (component) =>
  component ? component.canLeave() : true;
