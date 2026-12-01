import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';

import { environment } from '../../../../../environments/environment';
import { authSession } from '../../../../core/auth/auth-session.fixture';
import { AuthService } from '../../../../core/auth/auth.service';
import { apiUrl } from '../../../../core/config/api';
import { LanguageService } from '../../../../core/services/language.service';
import { ProjectsService } from '../../services/projects.service';
import {
  paginated,
  projectDetailDto,
  projectListDto,
  projectsPageDto,
} from '../../testing/projects.memory';
import { ProjectsList } from './projects-list';

const LIST = apiUrl(environment.apiUrl, 'admin/projects');
const PAGE = apiUrl(environment.apiUrl, 'admin/pages/projects');

const PROJECT_GRANTS = [
  'projects.view',
  'projects.create',
  'projects.update',
  'projects.delete',
] as const;

describe('ProjectsList switches (one click = one request)', () => {
  let http: HttpTestingController;

  async function settle(fixture: { detectChanges(): void; whenStable(): Promise<void> }) {
    await new Promise((resolve) => setTimeout(resolve, 20));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function render() {
    TestBed.configureTestingModule({
      imports: [ProjectsList],
      providers: [
        MessageService,
        provideHttpClient(withInterceptors([])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    localStorage.setItem('codetech.language', 'ar');
    TestBed.inject(LanguageService).set('ar');
    TestBed.inject(AuthService).session.set(
      authSession({
        token: 't',
        email: 'admin@codetech.sa',
        name: 'Admin',
        profileLoaded: true,
        permissions: [...PROJECT_GRANTS],
      }),
    );
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ProjectsList);
    fixture.detectChanges();
    http
      .expectOne((request) => request.url.startsWith(LIST) && request.method === 'GET')
      .flush(paginated([projectListDto(1)], LIST));
    http.expectOne(PAGE).flush({
      data: projectsPageDto({ sections: { stats_visible: false, projects_visible: true } }),
    });
    await settle(fixture);
    return {
      fixture,
      root: fixture.nativeElement as HTMLElement,
      api: TestBed.inject(ProjectsService),
    };
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
  });

  afterEach(() => {
    http?.verify();
    TestBed.resetTestingModule();
  });

  it('keeps the catalog switch outside any label, so it is named by aria-label only', async () => {
    const { root } = await render();
    const toggle = root.querySelector('.projects-board__catalog p-toggleswitch');

    expect(toggle).not.toBeNull();
    expect(toggle?.closest('label')).toBeNull();
    expect(toggle?.querySelector('input')?.getAttribute('aria-label')).toBe('المشاريع');
  });

  it('sends a single PATCH when the catalog switch is clicked once', async () => {
    const { fixture, root, api } = await render();
    const toggle = root.querySelector<HTMLElement>('.projects-board__catalog p-toggleswitch')!;
    expect(api.catalogVisible()).toBe(true);

    toggle.click();
    fixture.detectChanges();

    const patches = http.match(
      (request) => request.method === 'PATCH' && request.url === `${PAGE}/sections`,
    );
    expect(patches).toHaveLength(1);
    expect(patches[0]?.request.body).toEqual({ projects_visible: false });
    expect(api.catalogVisible()).toBe(false);
    patches[0]?.flush({ data: projectsPageDto({}) });
  });

  it('sends a single PATCH when a project switch is clicked once', async () => {
    const { fixture, root } = await render();
    const toggle = root.querySelector<HTMLElement>('.project-tile__head p-toggleswitch')!;

    toggle.click();
    fixture.detectChanges();

    const patches = http.match(
      (request) => request.method === 'PATCH' && request.url === `${LIST}/1/status`,
    );
    expect(patches).toHaveLength(1);
    patches[0]?.flush({ data: projectDetailDto(1, { status: 'draft' }) });
  });
});
