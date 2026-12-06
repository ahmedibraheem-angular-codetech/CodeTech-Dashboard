import { createEditorLeaveGuard, type EditorLeaveCheck } from '../../../core/guards/editor-leave.guard';

export type ArticleEditorLeaveCheck = EditorLeaveCheck;

export const articleEditorLeaveGuard = createEditorLeaveGuard<ArticleEditorLeaveCheck>();
