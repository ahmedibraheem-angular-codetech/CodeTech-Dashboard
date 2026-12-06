import { createEditorLeaveGuard, type EditorLeaveCheck } from '../../../core/guards/editor-leave.guard';

export type ServiceEditorLeaveCheck = EditorLeaveCheck;

export const serviceEditorLeaveGuard = createEditorLeaveGuard<ServiceEditorLeaveCheck>();
