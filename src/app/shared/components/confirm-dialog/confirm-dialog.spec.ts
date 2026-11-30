import { TestBed } from '@angular/core/testing';

import { ConfirmDialog } from './confirm-dialog';

describe('ConfirmDialog', () => {
  const options = {
    title: 'Delete',
    message: 'Sure?',
    confirmLabel: 'Delete',
    cancelLabel: 'Cancel',
    danger: true,
  };

  function create() {
    const fixture = TestBed.createComponent(ConfirmDialog);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('resolves false and closes when Escape is pressed', async () => {
    const dialog = create();
    const answer = dialog.ask(options);
    expect(dialog.visible()).toBe(true);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(await answer).toBe(false);
    expect(dialog.visible()).toBe(false);
  });

  it('splits the message around the emphasis and keeps the summary optional', async () => {
    const dialog = create();
    expect(dialog.summary()).toEqual([]);
    expect(dialog.messageParts()).toEqual({ before: '', hit: '', after: '' });

    const answer = dialog.ask({
      ...options,
      message: 'The row B will go',
      emphasis: 'B',
      summary: [{ label: 'Label', value: 'Value', chip: true }],
    });
    expect(dialog.messageParts()).toEqual({ before: 'The row ', hit: 'B', after: ' will go' });
    expect(dialog.summary()).toEqual([{ label: 'Label', value: 'Value', chip: true }]);

    dialog.cancel();
    expect(await answer).toBe(false);
  });

  it('renders no summary or emphasis markup for plain options', async () => {
    const fixture = TestBed.createComponent(ConfirmDialog);
    fixture.detectChanges();
    const dialog = fixture.componentInstance;
    const answer = dialog.ask(options);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(document.querySelector('.app-confirm__summary')).toBeNull();
    expect(document.querySelector('.app-confirm__emphasis')).toBeNull();
    expect(document.querySelector('.app-confirm__message')?.textContent?.trim()).toBe('Sure?');

    dialog.cancel();
    expect(await answer).toBe(false);
    fixture.detectChanges();
  });

  it('ignores Escape while closed and still confirms with the button', async () => {
    const dialog = create();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(dialog.visible()).toBe(false);

    const answer = dialog.ask(options);
    dialog.confirm();
    expect(await answer).toBe(true);
  });
});
