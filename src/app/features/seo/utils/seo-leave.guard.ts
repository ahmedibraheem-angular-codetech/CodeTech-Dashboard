import { createEditorLeaveGuard, type EditorLeaveCheck } from '../../../core/guards/editor-leave.guard';

export const seoLeaveGuard = createEditorLeaveGuard<EditorLeaveCheck>();
