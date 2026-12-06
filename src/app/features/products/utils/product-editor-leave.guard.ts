import { createEditorLeaveGuard, type EditorLeaveCheck } from '../../../core/guards/editor-leave.guard';

export type ProductEditorLeaveCheck = EditorLeaveCheck;

export const productEditorLeaveGuard = createEditorLeaveGuard<ProductEditorLeaveCheck>();
