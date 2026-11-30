import { forwardRef, inject, signal } from '@angular/core';

import { ProductEditor } from '../product-editor';

export const PRODUCT_EDITOR_STEP_HOST = { style: 'display: contents' };

export abstract class EditorStep {
  protected readonly editor = inject(forwardRef(() => ProductEditor));
  private readonly tabs = signal<Record<string, number>>({});

  protected tab(key: string, length: number): number {
    return Math.min(Math.max(this.tabs()[key] ?? 0, 0), Math.max(length - 1, 0));
  }

  protected selectTab(key: string, index: number): void {
    this.tabs.update((tabs) => ({ ...tabs, [key]: Math.max(index, 0) }));
  }
}
