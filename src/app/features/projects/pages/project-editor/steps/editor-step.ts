import { forwardRef, inject, signal } from '@angular/core';

import { tabAfterRemoval } from '../../../utils/project-editor-tabs';
import { ProjectEditor } from '../project-editor';

export const PROJECT_EDITOR_STEP_HOST = { style: 'display: contents' };

export abstract class EditorStep {
  protected readonly editor = inject(forwardRef(() => ProjectEditor));
  private readonly tabs = signal<Record<string, number>>({});

  /** The item tab shown for a list, kept inside the list's bounds. */
  protected tab(key: string, length: number): number {
    return Math.min(Math.max(this.tabs()[key] ?? 0, 0), Math.max(length - 1, 0));
  }

  protected selectTab(key: string, index: number): void {
    this.tabs.update((tabs) => ({ ...tabs, [key]: Math.max(index, 0) }));
  }

  /** Call after appending an item; activates the new last tab. */
  protected tabAdded(key: string, length: number): void {
    this.selectTab(key, length - 1);
  }

  /** Call after deleting the item at `removed`; keeps the same item active when it survives. */
  protected tabRemoved(key: string, removed: number, length: number): void {
    const active = this.tab(key, length + 1);
    this.selectTab(key, tabAfterRemoval(active, removed, length));
  }
}
