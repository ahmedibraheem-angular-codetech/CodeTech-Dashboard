import { createEditorLeaveGuard, type EditorLeaveCheck } from '../../../core/guards/editor-leave.guard';

export type ProductEditorLeaveCheck = EditorLeaveCheck;

/** Lets the product editor ask before unsaved changes are dropped by a route change. */
export const productEditorLeaveGuard = createEditorLeaveGuard<ProductEditorLeaveCheck>();
