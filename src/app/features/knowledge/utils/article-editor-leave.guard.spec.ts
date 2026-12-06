import { TestBed } from '@angular/core/testing';
import type { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';

import {
  articleEditorLeaveGuard,
  type ArticleEditorLeaveCheck,
} from './article-editor-leave.guard';

describe('articleEditorLeaveGuard', () => {
  const route = {} as ActivatedRouteSnapshot;
  const state = {} as RouterStateSnapshot;

  function run(component: ArticleEditorLeaveCheck | null) {
    return TestBed.runInInjectionContext(() =>
      articleEditorLeaveGuard(component as ArticleEditorLeaveCheck, route, state, state),
    );
  }

  it('allows the navigation when the component has nothing to protect', async () => {
    const canLeave = vi.fn().mockReturnValue(true);

    expect(await run({ canLeave })).toBe(true);
    expect(canLeave).toHaveBeenCalledTimes(1);
  });

  it('blocks the navigation when the component refuses to leave', async () => {
    expect(await run({ canLeave: () => false })).toBe(false);
  });

  it('waits for an asynchronous answer, such as a confirm dialog', async () => {
    expect(await run({ canLeave: () => Promise.resolve(false) })).toBe(false);
    expect(await run({ canLeave: () => Promise.resolve(true) })).toBe(true);
  });

  it('allows the navigation when there is no component instance', async () => {
    expect(await run(null)).toBe(true);
  });
});
