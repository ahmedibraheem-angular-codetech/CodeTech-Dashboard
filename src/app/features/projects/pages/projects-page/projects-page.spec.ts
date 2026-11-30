import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';

import { environment } from '../../../../../environments/environment';
import { authSession } from '../../../../core/auth/auth-session.fixture';
import { AuthService } from '../../../../core/auth/auth.service';
import { apiUrl } from '../../../../core/config/api';
import { LanguageService } from '../../../../core/services/language.service';
import { projectsPageDto } from '../../testing/projects.memory';
import { ProjectsPageManage } from './projects-page';

const PAGE = apiUrl(environment.apiUrl, 'admin/pages/projects');
const STATS = apiUrl(environment.apiUrl, 'admin/projects-page/stats');

const PROJECT_GRANTS = [
  'projects.view',
  'projects.create',
  'projects.update',
  'projects.delete',
] as const;

describe('ProjectsPageManage (HTTP)', () => {
  let http: HttpTestingController;

  const dialogRoot = (): HTMLElement => document.body;

  afterEach(() => {
    document.querySelectorAll('.p-dialog-mask, .p-dialog').forEach((node) => node.remove());
    http?.verify();
  });

  async function settle(fixture: { detectChanges(): void; whenStable(): Promise<unknown> }) {
    await new Promise((resolve) => setTimeout(resolve, 20));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function render() {
    TestBed.configureTestingModule({
      imports: [ProjectsPageManage],
      providers: [
        MessageService,
        provideHttpClient(withInterceptors([])),
        provideHttpClientTesting(),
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
    const fixture = TestBed.createComponent(ProjectsPageManage);
    fixture.detectChanges();
    http.expectOne(PAGE).flush({ data: projectsPageDto() });
    await settle(fixture);
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  it('renders the numbers panel with API stats', async () => {
    const { root } = await render();
    expect(root.textContent).toContain('إدارة صفحة المشاريع');
    expect(root.textContent).toContain('أرقام كود التقنية');
    expect(root.textContent).toContain('رضا العملاء');
    expect(root.textContent).toContain('4.8');
    expect(root.querySelectorAll('.projects-numbers__card')).toHaveLength(4);
  });

  it('applies the outer container and card class hooks from the design', async () => {
    const { root } = await render();
    const panel = root.querySelector('.projects-numbers-panel');
    const tray = root.querySelector('.projects-numbers-panel .projects-numbers');
    expect(panel).not.toBeNull();
    expect(tray).not.toBeNull();
    expect(tray?.classList.contains('is-off')).toBe(true);
    expect(root.querySelector('.projects-numbers__grid')).not.toBeNull();
    expect(root.querySelector('.projects-numbers__card')).not.toBeNull();
  });

  it('opens the bulk numbers editor with a card per stat', async () => {
    const { fixture, root } = await render();
    const edit = root.querySelector('.projects-numbers__edit') as HTMLButtonElement | null;
    expect(edit).not.toBeNull();
    edit?.click();
    fixture.detectChanges();
    await settle(fixture);

    expect(dialogRoot().textContent).toContain('تعديل أرقام كود التقنية');
    expect(dialogRoot().querySelectorAll('.projects-numbers-editor__card')).toHaveLength(4);
    expect(dialogRoot().textContent).toContain('نقطة 1');
    expect(dialogRoot().textContent).toContain('الجواب');
  });

  it('switches editor field values when the content locale changes', async () => {
    const { fixture, root } = await render();
    (root.querySelector('.projects-numbers__edit') as HTMLButtonElement).click();
    fixture.detectChanges();
    await settle(fixture);

    const firstLabel = () =>
      dialogRoot().querySelector('.projects-numbers-editor__card input') as HTMLInputElement | null;
    expect(firstLabel()?.value).toBe('رضا العملاء');

    const english = dialogRoot().querySelector(
      '.locale-switch__option[aria-pressed="false"]',
    ) as HTMLButtonElement | null;
    expect(english?.textContent).toContain('English');
    english?.click();
    fixture.detectChanges();
    await settle(fixture);

    expect(firstLabel()?.value).toBe('Customer satisfaction');
    expect(dialogRoot().textContent).toContain('Point 1');
    expect(dialogRoot().textContent).toContain('Answer');
  });

  it('toggles numbers via stats_visible sections patch', async () => {
    const { fixture } = await render();
    fixture.componentInstance['toggleNumbers'](true);
    const req = http.expectOne(`${PAGE}/sections`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ stats_visible: true });
    req.flush({
      data: projectsPageDto({ sections: { stats_visible: true, projects_visible: true } }),
    });
    await settle(fixture);
    expect(fixture.componentInstance.content()?.numbersEnabled).toBe(true);
  });

  it('saves numbers with create/update and reorder', async () => {
    const { fixture, root } = await render();
    (root.querySelector('.projects-numbers__edit') as HTMLButtonElement).click();
    fixture.detectChanges();
    await settle(fixture);

    fixture.componentInstance['saveNumbers']();
    for (const id of [1, 2, 3, 4]) {
      const req = http.expectOne(`${STATS}/${id}`);
      expect(req.request.method).toBe('PUT');
      req.flush({
        data: {
          id,
          title: { ar: `عنوان ${id}`, en: `Title ${id}` },
          value: { ar: String(id), en: String(id) },
        },
      });
    }
    const reorder = http.expectOne(`${STATS}/reorder`);
    expect(reorder.request.body).toEqual({ ids: [1, 2, 3, 4] });
    reorder.flush('');
    await settle(fixture);
    expect(fixture.componentInstance.editorOpen()).toBe(false);
  });

  async function openEditor(fixture: Awaited<ReturnType<typeof render>>['fixture']) {
    fixture.componentInstance['openNumbersEditor']();
    fixture.detectChanges();
    await settle(fixture);
  }

  const statBody = (id: number) => ({
    data: { id, title: { ar: `عنوان ${id}`, en: `Title ${id}` }, value: { ar: '1', en: '1' } },
  });

  it('deletes stats removed in the editor on the server before saving the rest', async () => {
    const { fixture } = await render();
    await openEditor(fixture);
    const page = fixture.componentInstance;

    page['removeDraft'](1);
    page['saveNumbers']();

    const removal = http.expectOne(`${STATS}/2`);
    expect(removal.request.method).toBe('DELETE');
    removal.flush('');
    for (const id of [1, 3, 4]) {
      http.expectOne(`${STATS}/${id}`).flush(statBody(id));
    }
    const reorder = http.expectOne(`${STATS}/reorder`);
    expect(reorder.request.body).toEqual({ ids: [1, 3, 4] });
    reorder.flush('');
    await settle(fixture);

    expect(page.editorOpen()).toBe(false);
    expect(page.content()?.numbers.map((item) => item.id)).toEqual(['1', '3', '4']);
  });

  it('saves when every stat was removed', async () => {
    const { fixture } = await render();
    await openEditor(fixture);
    const page = fixture.componentInstance;
    for (let index = 3; index >= 0; index -= 1) {
      page['removeDraft'](index);
    }
    expect(page['canSave']()).toBe(true);
    page['saveNumbers']();
    for (const id of [1, 2, 3, 4]) {
      http.expectOne(`${STATS}/${id}`).flush('');
    }
    await settle(fixture);
    expect(page.content()?.numbers).toEqual([]);
    expect(page.editorOpen()).toBe(false);
  });

  it('reloads the server list when a save with removals fails', async () => {
    const { fixture } = await render();
    await openEditor(fixture);
    const page = fixture.componentInstance;
    page['removeDraft'](0);
    page['saveNumbers']();
    http.expectOne(`${STATS}/1`).flush('', { status: 500, statusText: 'Server Error' });
    http.expectOne(PAGE).flush({ data: projectsPageDto({ stats: [] }) });
    await settle(fixture);

    expect(page.editorOpen()).toBe(true);
    expect(page.content()?.numbers).toEqual([]);
  });

  it('blocks saving until every stat has a label and value in both languages', async () => {
    const { fixture } = await render();
    await openEditor(fixture);
    const page = fixture.componentInstance;
    page.drafts.update((items) =>
      items.map((item, index) =>
        index === 0 ? { ...item, value: { ar: item.value.ar, en: '' } } : item,
      ),
    );
    fixture.detectChanges();

    expect(page['canSave']()).toBe(false);
    expect(dialogRoot().querySelector('.projects-numbers-editor__hint')).not.toBeNull();
    page['saveNumbers']();
    http.expectNone(() => true);
  });

  it('hides the delete action in the editor without the delete permission', async () => {
    const { fixture } = await render();
    TestBed.inject(AuthService).session.update((session) =>
      session ? { ...session, permissions: ['projects.view', 'projects.update'] } : session,
    );
    await openEditor(fixture);

    expect(dialogRoot().querySelector('.projects-numbers-editor__delete')).toBeNull();
    fixture.componentInstance['removeDraft'](0);
    expect(fixture.componentInstance.drafts()).toHaveLength(4);
  });

  it('shows an error state with retry when the page fails to load', async () => {
    TestBed.configureTestingModule({
      imports: [ProjectsPageManage],
      providers: [
        MessageService,
        provideHttpClient(withInterceptors([])),
        provideHttpClientTesting(),
      ],
    });
    TestBed.inject(LanguageService).set('ar');
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ProjectsPageManage);
    fixture.detectChanges();
    http.expectOne(PAGE).flush('', { status: 500, statusText: 'Server Error' });
    await settle(fixture);
    const root = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.status()).toBe('error');
    expect(root.querySelector('app-state-view p-progress-spinner')).toBeNull();
    expect(root.textContent).toContain('تعذّر تحميل بيانات صفحة المشاريع');

    fixture.componentInstance['retry']();
    await settle(fixture);
    expect(root.querySelector('app-state-view p-progress-spinner')).not.toBeNull();
    http.expectOne(PAGE).flush({ data: projectsPageDto() });
    await settle(fixture);
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(root.querySelectorAll('.projects-numbers__card')).toHaveLength(4);
  });

  it('renders stat values left-to-right so values like 8+ keep their sign position', async () => {
    const { root } = await render();
    const value = root.querySelector('.projects-numbers__card p bdi');
    expect(value?.getAttribute('dir')).toBe('ltr');
  });
});
