import { createEditorLeaveGuard, type EditorLeaveCheck } from '../../../core/guards/editor-leave.guard';

export type LeaveCheck = EditorLeaveCheck;

export const projectEditorLeaveGuard = createEditorLeaveGuard<LeaveCheck>();
