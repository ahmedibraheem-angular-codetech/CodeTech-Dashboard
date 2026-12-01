import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, type Route } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { routes } from '../../app.routes';
import { BreadcrumbService } from '../../core/services/breadcrumb.service';

@Component({ template: '' })
class Blank {}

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

describe('Projects routes (breadcrumbs, Figma parity)', () => {
  const projectsRoute = findRoute(routes, 'projects');
  const child = (path: string) => projectsRoute?.children?.find((route) => route.path === path);

  beforeEach(() => {
    // Same route data as the real config, with stub components, so only the breadcrumb logic runs.
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'projects',
            data: projectsRoute?.data,
            children: [
              { path: ':id/edit', component: Blank, data: child(':id/edit')?.data },
              { path: ':id', component: Blank, data: child(':id')?.data },
            ],
          },
        ]),
      ],
    });
  });

  it('shows home > project group > manage > project name on the detail page', async () => {
    const breadcrumbs = TestBed.inject(BreadcrumbService);
    breadcrumbs.setLabel('/projects/wasly', 'Wasly');
    await RouterTestingHarness.create('/projects/wasly');
    expect(breadcrumbs.crumbs().map((crumb) => crumb.key)).toEqual([
      'nav.home',
      'project.crumbGroup',
      'project.crumbManage',
      'Wasly',
    ]);
  });

  it('uses the same section crumbs on detail and edit', async () => {
    const breadcrumbs = TestBed.inject(BreadcrumbService);
    breadcrumbs.setLabel('/projects/wasly', 'Wasly');
    const harness = await RouterTestingHarness.create('/projects/wasly');
    const detail = breadcrumbs.crumbs().slice(0, 3);
    await harness.navigateByUrl('/projects/wasly/edit');
    expect(breadcrumbs.crumbs().slice(0, 3)).toEqual(detail);
  });
});
