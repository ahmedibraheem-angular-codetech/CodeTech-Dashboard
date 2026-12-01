import { createEditorLeaveGuard, type EditorLeaveCheck } from '../../../core/guards/editor-leave.guard';

/** Asks before unsaved SEO edits are dropped by a route change. */
export const seoLeaveGuard = createEditorLeaveGuard<EditorLeaveCheck>();
