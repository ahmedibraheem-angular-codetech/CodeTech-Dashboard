import type { Route } from '@angular/router';

import { routes } from '../../app.routes';
import { articleEditorLeaveGuard } from './utils/article-editor-leave.guard';

function findRoute(list: readonly Route[], path: string): Route | undefined {
  for (const route of list) {
    if (route.path === path) {
      return route;
    }
    const nested = route.children ? findRoute(route.children, path) : undefined;
    if (nested) {
      return nested;
    }
  }
  return undefined;
}

describe('Knowledge routes', () => {
  const knowledgeRoute = findRoute(routes, 'knowledge');

  it('protects create and edit with the shared leave guard', () => {
    expect(findRoute(knowledgeRoute?.children ?? [], 'new')?.canDeactivate).toEqual([
      articleEditorLeaveGuard,
    ]);
    expect(findRoute(knowledgeRoute?.children ?? [], ':id/edit')?.canDeactivate).toEqual([
      articleEditorLeaveGuard,
    ]);
    expect(findRoute(knowledgeRoute?.children ?? [], ':id')?.canDeactivate).toBeUndefined();
  });
});
