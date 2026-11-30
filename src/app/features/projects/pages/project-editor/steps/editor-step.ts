import { forwardRef, inject, signal } from '@angular/core';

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
}
