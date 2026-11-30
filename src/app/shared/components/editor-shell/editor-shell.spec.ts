import { TestBed } from '@angular/core/testing';

import type { AppLanguage } from '../../../core/i18n/language';
import { EditorShell, type EditorShellLabels } from './editor-shell';

const LABELS: EditorShellLabels = {
  saveDraft: 'Save draft',
  publish: 'Publish',
  unpublish: 'Unpublish',
  save: 'Save',
  next: 'Next',
  previous: 'Previous',
  finish: 'Finish',
  loading: 'Loading',
  missing: 'Missing',
  error: 'Error',
  remove: 'Delete',
  undo: 'Undo',
};

describe('EditorShell undo button', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  function render(inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(EditorShell);
    const defaults: Record<string, unknown> = {
      title: 'Edit',
      mode: 'edit',
      status: 'ready',
      steps: [
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B' },
      ],
      active: 0,
      locale: 'ar' satisfies AppLanguage,
      labels: LABELS,
    };
    for (const [key, value] of Object.entries({ ...defaults, ...inputs })) {
      fixture.componentRef.setInput(key, value);
    }
    fixture.detectChanges();
    let undone = 0;
    fixture.componentInstance.undo.subscribe(() => (undone += 1));
    const undoButton = (): HTMLButtonElement | null =>
      (fixture.nativeElement as HTMLElement).querySelector('.pi-undo')?.closest('button') ?? null;
    return { fixture, undoButton, undone: () => undone };
  }

  it('shows an enabled undo button by default when undoable', () => {
    const { undoButton } = render({ undoable: true });

    expect(undoButton()).not.toBeNull();
    expect(undoButton()!.disabled).toBe(false);
  });

  it('emits undo once when the enabled button is clicked', () => {
    const { undoButton, undone } = render({ undoable: true });

    undoButton()!.click();

    expect(undone()).toBe(1);
  });

  it('disables the button and does not emit undo when undoDisabled is true', () => {
    const { undoButton, undone } = render({ undoable: true, undoDisabled: true });

    expect(undoButton()!.disabled).toBe(true);
    undoButton()!.click();

    expect(undone()).toBe(0);
  });

  it('keeps disabling the button while saving', () => {
    const { undoButton, undone } = render({ undoable: true, saving: true });

    expect(undoButton()!.disabled).toBe(true);
    undoButton()!.click();

    expect(undone()).toBe(0);
  });

  it('does not render the button when not undoable', () => {
    const { undoButton } = render({ undoable: false });

    expect(undoButton()).toBeNull();
  });
});
