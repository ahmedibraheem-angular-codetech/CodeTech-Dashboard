import type { CanDeactivateFn } from '@angular/router';

export interface ProductEditorLeaveCheck {
  canLeave(): boolean | Promise<boolean>;
}

/** Lets the product editor ask before unsaved changes are dropped by a route change. */
export const productEditorLeaveGuard: CanDeactivateFn<ProductEditorLeaveCheck> = (component) =>
  component ? component.canLeave() : true;
