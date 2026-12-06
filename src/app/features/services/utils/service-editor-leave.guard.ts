import { createEditorLeaveGuard, type EditorLeaveCheck } from '../../../core/guards/editor-leave.guard';

export type ServiceEditorLeaveCheck = EditorLeaveCheck;

/** Lets the service editor ask before unsaved changes are dropped by a route change. */
export const serviceEditorLeaveGuard = createEditorLeaveGuard<ServiceEditorLeaveCheck>();
