import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { flushUi } from '../../../../testing/flush-ui';
import { Breadcrumbs } from './breadcrumbs';

@Component({ template: '' })
class Blank {}

describe('Breadcrumbs', () => {
  async function renderAt(url: string) {
    TestBed.configureTestingModule({
      imports: [Breadcrumbs],
      providers: [
        provideRouter([
          {
            path: 'projects',
            data: { breadcrumb: 'nav.projects' },
            children: [
              {
                path: '',
                component: Blank,
                data: { breadcrumb: 'project.manage', breadcrumbParent: 'project.manage' },
              },
            ],
          },
          { path: 'services', component: Blank, data: { breadcrumb: 'nav.services' } },
        ]),
      ],
    });
    localStorage.setItem('codetech.language', 'en');
    await TestBed.inject(Router).navigateByUrl(url);
    const fixture = TestBed.createComponent(Breadcrumbs);
    fixture.detectChanges();
    await flushUi(fixture);
    return fixture;
  }

  it('renders crumbs that share a url without a duplicate-key warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fixture = await renderAt('/projects');
    const root: HTMLElement = fixture.nativeElement;

    expect(root.querySelectorAll('a')).toHaveLength(2);
    expect(root.querySelector('[aria-current="page"]')).not.toBeNull();
    const messages = [...warn.mock.calls, ...error.mock.calls].flat().join(' ');
    expect(messages).not.toContain('NG0955');
  });

  it('keeps ordinary single-level breadcrumbs unchanged', async () => {
    const fixture = await renderAt('/services');
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelectorAll('a')).toHaveLength(1);
    expect(root.querySelector('a')?.getAttribute('href')).toBe('/');
    expect(root.querySelector('[aria-current="page"]')?.textContent?.trim()).toBeTruthy();
  });
});
