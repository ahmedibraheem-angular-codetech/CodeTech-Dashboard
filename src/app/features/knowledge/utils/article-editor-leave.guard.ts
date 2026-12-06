import { createEditorLeaveGuard, type EditorLeaveCheck } from '../../../core/guards/editor-leave.guard';

export type ArticleEditorLeaveCheck = EditorLeaveCheck;

/** Lets the article editor ask before unsaved changes are dropped by a route change. */
export const articleEditorLeaveGuard = createEditorLeaveGuard<ArticleEditorLeaveCheck>();
