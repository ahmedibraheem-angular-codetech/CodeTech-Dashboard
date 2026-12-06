import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';

import { authSession } from '../../../../core/auth/auth-session.fixture';
import { AuthService } from '../../../../core/auth/auth.service';
import { ApiError } from '../../../../core/http/api-error';
import { BreadcrumbService } from '../../../../core/services/breadcrumb.service';
import { LanguageService } from '../../../../core/services/language.service';
import {
  blankProject,
  localeText,
  projectGalleryImage,
  projectIdentityButton,
  projectMedia,
  projectPoint,
} from '../../models/project.model';
import { ProjectsService } from '../../services/projects.service';
import { PROJECTS_SEED, ProjectsMemoryService } from '../../testing/projects.memory';
import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { ProjectDetailPage } from './project-detail';

const PROJECT_GRANTS = [
  'projects.view',
  'projects.create',
  'projects.update',
  'projects.delete',
] as const;

describe('ProjectDetailPage', () => {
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

  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.inject(LanguageService).set('ar');
  });

  async function settle(fixture: {
    detectChanges(): void;
    whenStable(): Promise<unknown>;
  }): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 20));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function render(
    id: string,
    api?: Pick<ProjectsService, 'get'> & Partial<Pick<ProjectsService, 'setFeatured'>>,
    permissions: readonly string[] = PROJECT_GRANTS,
  ) {
    TestBed.configureTestingModule({
      imports: [ProjectDetailPage],
      providers: [
        MessageService,
        { provide: ProjectsService, useClass: ProjectsMemoryService },
        provideRouter([]),
      ],
    });
    if (api) {
      TestBed.overrideProvider(ProjectsService, { useValue: api });
    }
    localStorage.setItem('codetech.language', 'ar');
    TestBed.inject(LanguageService).set('ar');
    TestBed.inject(AuthService).session.set(
      authSession({
        token: 't',
        email: 'admin@codetech.sa',
        name: 'Admin',
        profileLoaded: true,
        permissions: [...permissions],
      }),
    );
    const fixture = TestBed.createComponent(ProjectDetailPage);
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    await settle(fixture);
    return fixture;
  }

  function openTab(
    fixture: { detectChanges(): void; nativeElement: HTMLElement },
    label: string,
  ): void {
    const root: HTMLElement = fixture.nativeElement;
    const tab = [...root.querySelectorAll('button, a, [role="tab"]')].find((item) =>
      item.textContent?.includes(label),
    );
    expect(tab).toBeTruthy();
    (tab as HTMLElement).click();
    fixture.detectChanges();
  }

  it('renders project data and edit navigation', async () => {
    const fixture = await render('wasly');
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('وصلني');
    expect(root.querySelector('.detail-status')).not.toBeNull();
    expect(root.querySelector('a.detail-edit[href="/projects/wasly/edit"]')).not.toBeNull();
    expect(root.querySelector('a.detail-edit .pi-pen-to-square')).not.toBeNull();
    expect(root.querySelector('app-page-tabs')).not.toBeNull();
    expect(root.textContent).toContain('عن المشروع');
  });

  it('renders about cards, challenges, tools, solutions, and the solutions image', async () => {
    const fixture = await render('wasly');
    const root: HTMLElement = fixture.nativeElement;

    expect(root.textContent).toContain('نبذة عن المشروع');
    expect(root.textContent).toContain('لماذا هذا المشروع');
    expect(root.querySelector('.detail-photo')).not.toBeNull();

    openTab(fixture, 'التحديات');
    expect(root.textContent).toContain('أبرز تحديات المشروع');
    expect(root.textContent).toContain('تعقيد التكامل');
    expect(
      root.querySelector('.challenge-grid .pi-share-alt, .detail-tabs__media .pi-share-alt'),
    ).not.toBeNull();
    expect(root.textContent).toContain('التكامل الرقمي');
    const tool = root.querySelector('.project-detail__tool img') as HTMLImageElement | null;
    expect(tool?.getAttribute('src')).toBeTruthy();
    expect(tool?.getAttribute('src')).not.toBe('');

    openTab(fixture, 'الحلول ومعرض');
    expect(root.textContent).toContain('الحلول المقدمة');
    expect(root.textContent).toContain('منصة موحدة');
    const solutionsImage = root.querySelector('.detail-photo') as HTMLImageElement | null;
    expect(solutionsImage?.getAttribute('src')).toBeTruthy();
    expect(solutionsImage?.getAttribute('src')).not.toBe('');
  });

  it('renders uploaded aboutCards, features, and results images and icons', async () => {
    const aboutImage = {
      ...projectPoint(localeText('بطاقة بصورة', 'Card with image'), localeText()),
      image: {
        ar: { imageName: 'about.png', imageUrl: '/images/about-card.png', imageUuid: null },
        en: { imageName: '', imageUrl: '', imageUuid: null },
      },
    };
    const featureIcon = {
      ...projectPoint(localeText('ميزة بأيقونة', 'Feature with icon'), localeText()),
      image: {
        ar: { imageName: 'icon', imageUrl: 'icon:pi-bolt', imageUuid: null },
        en: { imageName: '', imageUrl: '', imageUuid: null },
      },
    };
    const resultImage = {
      ...projectPoint(localeText(), localeText()),
      image: {
        ar: { imageName: 'result.png', imageUrl: '/images/result.png', imageUuid: null },
        en: { imageName: '', imageUrl: '', imageUuid: null },
      },
    };
    const project = {
      ...blankProject(),
      id: 'visuals',
      name: localeText('مشروع بصري', 'Visual project'),
      aboutCards: [aboutImage],
      challenges: [
        {
          ...projectPoint(localeText('تحدي محفوظ', 'Kept challenge'), localeText()),
          image: {
            ar: { imageName: 'icon', imageUrl: 'icon:pi-exclamation-triangle', imageUuid: null },
            en: { imageName: '', imageUrl: '', imageUuid: null },
          },
        },
      ],
      solutions: [
        {
          ...projectPoint(localeText('حل محفوظ', 'Kept solution'), localeText()),
          image: {
            ar: { imageName: 'solution.png', imageUrl: '/images/solution.png', imageUuid: null },
            en: { imageName: '', imageUrl: '', imageUuid: null },
          },
        },
      ],
      features: [featureIcon],
      results: [resultImage],
    };
    const fixture = await render('visuals', { get: () => of(project) });
    const root: HTMLElement = fixture.nativeElement;

    const aboutThumb = [
      ...root.querySelectorAll('.challenge-grid img, .detail-tabs__media img, .detail-stats img'),
    ].find((image) => image.getAttribute('src') === '/images/about-card.png');
    expect(aboutThumb).toBeTruthy();
    expect(root.textContent).toContain('بطاقة بصورة');

    openTab(fixture, 'خصائص المشروع');
    expect(
      root.querySelector('.challenge-grid .pi-bolt, .detail-tabs__media .pi-bolt'),
    ).not.toBeNull();
    expect(root.textContent).toContain('ميزة بأيقونة');

    openTab(fixture, 'النتائج المحققة');
    const resultThumb = [
      ...root.querySelectorAll('.challenge-grid img, .detail-tabs__media img, .detail-stats img'),
    ].find((image) => image.getAttribute('src') === '/images/result.png');
    expect(resultThumb).toBeTruthy();

    openTab(fixture, 'التحديات');
    expect(
      root.querySelector(
        '.challenge-grid .pi-exclamation-triangle, .detail-tabs__media .pi-exclamation-triangle',
      ),
    ).not.toBeNull();
    expect(root.textContent).toContain('تحدي محفوظ');

    openTab(fixture, 'الحلول ومعرض');
    const solutionThumb = [
      ...root.querySelectorAll('.challenge-grid img, .detail-tabs__media img, .detail-stats img'),
    ].find((image) => image.getAttribute('src') === '/images/solution.png');
    expect(solutionThumb).toBeTruthy();
    expect(root.textContent).toContain('حل محفوظ');
  });

  it('omits image-only points with empty or invalid image values', async () => {
    const project = {
      ...blankProject(),
      id: 'invalid-visuals',
      name: localeText('نقاط فارغة', 'Empty points'),
      aboutCards: [
        {
          ...projectPoint(),
          image: {
            ar: { imageName: '', imageUrl: '', imageUuid: null },
            en: { imageName: '', imageUrl: '', imageUuid: null },
          },
        },
        {
          ...projectPoint(),
          image: {
            ar: { imageName: 'bad', imageUrl: 'icon:not valid', imageUuid: null },
            en: { imageName: '', imageUrl: '', imageUuid: null },
          },
        },
      ],
      features: [
        {
          ...projectPoint(),
          image: {
            ar: { imageName: '', imageUrl: '', imageUuid: null },
            en: { imageName: '', imageUrl: '', imageUuid: null },
          },
        },
      ],
      results: [
        {
          ...projectPoint(),
          image: {
            ar: { imageName: 'bad', imageUrl: 'icon:', imageUuid: null },
            en: { imageName: '', imageUrl: '', imageUuid: null },
          },
        },
      ],
      challenges: [projectPoint()],
      solutions: [projectPoint()],
    };
    const fixture = await render('invalid-visuals', { get: () => of(project) });
    const root: HTMLElement = fixture.nativeElement;

    expect(root.textContent).not.toContain('نبذة عن المشروع');
    expect(root.querySelectorAll('.challenge-grid li, .detail-tabs__media li')).toHaveLength(0);

    openTab(fixture, 'خصائص المشروع');
    expect(root.querySelector('.detail-panel')).toBeNull();
    expect(root.querySelectorAll('.challenge-grid li, .detail-tabs__media li')).toHaveLength(0);

    openTab(fixture, 'النتائج المحققة');
    expect(root.querySelector('.detail-panel')).toBeNull();
    expect(root.querySelectorAll('.challenge-grid li, .detail-tabs__media li')).toHaveLength(0);

    openTab(fixture, 'التحديات');
    expect(root.textContent).not.toContain('أبرز تحديات المشروع');
    expect(root.querySelectorAll('.challenge-grid li, .detail-tabs__media li')).toHaveLength(0);

    openTab(fixture, 'الحلول ومعرض');
    expect(root.querySelector('.detail-panel')).toBeNull();
    expect(root.querySelectorAll('.challenge-grid li, .detail-tabs__media li')).toHaveLength(0);
    expect(
      [...root.querySelectorAll('img')].every((image) => (image.getAttribute('src') ?? '') !== ''),
    ).toBe(true);
  });

  it('renders locale-specific content for the omitted fields in English', async () => {
    const fixture = await render('wasly');
    TestBed.inject(LanguageService).set('en');
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;

    expect(root.textContent).toContain('About The Project');
    expect(root.textContent).toContain('Why this project');

    openTab(fixture, 'Challenges');
    expect(root.textContent).toContain('Key Project Challenges');
    expect(root.textContent).toContain('Integration complexity');
    expect(root.textContent).toContain('Digital Integration');
    expect(root.textContent).toContain('Integration tool');

    openTab(fixture, 'Solutions And Gallery');
    expect(root.textContent).toContain('Provided Solutions');
    expect(root.textContent).toContain('Unified platform');
  });

  it('omits empty optional sections and never renders empty image sources', async () => {
    const empty = {
      ...blankProject(),
      id: 'sparse',
      name: localeText('مشروع فارغ', 'Sparse project'),
      summary: localeText(),
      cover: {
        ar: { imageName: '', imageUrl: '', imageUuid: null },
        en: { imageName: '', imageUrl: '', imageUuid: null },
      },
      aboutCards: [projectPoint()],
      challenges: [projectPoint()],
      tools: [projectMedia()],
      solutions: [projectPoint()],
      solutionsImage: projectMedia(),
      features: [projectPoint(localeText('ميزة', 'Feature'), localeText())],
      results: [projectPoint()],
      gallery: [
        {
          id: 'g1',
          image: {
            ar: { imageName: '', imageUrl: '', imageUuid: null },
            en: { imageName: '', imageUrl: '', imageUuid: null },
          },
        },
      ],
      identityButtons: [
        {
          id: 'id1',
          title: localeText(),
          body: localeText(),
          images: [
            {
              id: 'i1',
              image: {
                ar: { imageName: '', imageUrl: '', imageUuid: null },
                en: { imageName: '', imageUrl: '', imageUuid: null },
              },
            },
            {
              id: 'i2',
              image: {
                ar: { imageName: 'icon', imageUrl: 'icon:pi-star', imageUuid: null },
                en: { imageName: '', imageUrl: '', imageUuid: null },
              },
            },
          ],
        },
      ],
    };
    const fixture = await render('sparse', { get: () => of(empty) });
    const root: HTMLElement = fixture.nativeElement;

    expect(root.querySelector('.detail-photo')).toBeNull();
    expect(root.textContent).not.toContain('نبذة عن المشروع');

    openTab(fixture, 'التحديات');
    expect(root.textContent).not.toContain('أبرز تحديات المشروع');
    expect(root.textContent).not.toContain('التكامل الرقمي');
    expect(root.querySelector('.detail-panel')).toBeNull();

    openTab(fixture, 'الحلول ومعرض');
    expect(root.querySelector('.detail-photo')).toBeNull();

    openTab(fixture, 'خصائص المشروع');
    expect(root.querySelector('.detail-panel h2')?.textContent).toContain('خصائص المشروع');
    expect(root.textContent).toContain('ميزة');

    openTab(fixture, 'النتائج المحققة');
    expect(root.querySelector('.detail-panel')).toBeNull();

    expect(
      [...root.querySelectorAll('img')].every((image) => (image.getAttribute('src') ?? '') !== ''),
    ).toBe(true);
  });

  it('renders identity with tube tabs and non-empty images', async () => {
    const fixture = await render('wasly');
    const root: HTMLElement = fixture.nativeElement;
    openTab(fixture, 'الهوية الرقمية');

    expect(root.querySelector('.detail-tabs')).not.toBeNull();
    expect(root.querySelector('.detail-tabs__tab.is-active')).not.toBeNull();
    expect(root.textContent).toContain('الهوية البصرية');
    expect(root.textContent).toContain('ألوان وصور تعكس شخصية العلامة للمشروع.');
    const images = root.querySelectorAll('.project-detail__identity img');
    expect(images.length).toBe(4);
    expect([...images].every((image) => (image as HTMLImageElement).src.length > 0)).toBe(true);
  });

  it('uses page tabs and products-style edit navigation', async () => {
    const fixture = await render('wasly');
    const root: HTMLElement = fixture.nativeElement;
    const labels = [...root.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent?.trim());
    expect(labels).toEqual([
      'عن المشروع',
      'التحديات والأدوات',
      'الحلول ومعرض المشروع',
      'خصائص المشروع',
      'النتائج المحققة',
      'الهوية الرقمية',
    ]);
    // SEO is an editor-only step; the read-only details page does not offer it.
    expect(root.textContent).not.toContain('SEO');
    expect(root.querySelector('a.detail-edit[href="/projects/wasly/edit"]')).not.toBeNull();
    expect(root.querySelector('button.detail-delete')).not.toBeNull();
  });

  it('shows an empty state for a missing project id', async () => {
    const fixture = await render('missing-project');
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('لم يتم العثور على هذا المشروع');
  });

  it('shows a retryable error state instead of "not found" when loading fails', async () => {
    const get = vi
      .fn<ProjectsService['get']>()
      .mockReturnValueOnce(throwError(() => new ApiError(500, null)))
      .mockImplementation((id) =>
        of(structuredClone(PROJECTS_SEED.find((item) => item.id === id) ?? null)),
      );
    const fixture = await render('wasly', { get });
    const root: HTMLElement = fixture.nativeElement;

    expect(fixture.componentInstance.status()).toBe('error');
    expect(root.textContent).not.toContain('لم يتم العثور على هذا المشروع');
    const retry = root.querySelector('app-state-view button') as HTMLButtonElement | null;
    expect(retry).not.toBeNull();
    retry?.click();
    await settle(fixture);

    expect(get).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(root.textContent).toContain('وصلني');
  });

  it('shows the offline state for a network failure', async () => {
    const fixture = await render('wasly', {
      get: () => throwError(() => new ApiError(0, null)),
    });
    expect(fixture.componentInstance.status()).toBe('offline');
    expect(fixture.nativeElement.querySelector('app-section-empty')).not.toBeNull();
  });

  it('loads the new project, resets the tab, and moves the breadcrumb label when the id changes', async () => {
    const fixture = await render('wasly');
    const breadcrumbs = TestBed.inject(BreadcrumbService);
    const setLabel = vi.spyOn(breadcrumbs, 'setLabel');
    const clearLabel = vi.spyOn(breadcrumbs, 'clearLabel');
    openTab(fixture, 'الهوية الرقمية');
    expect(fixture.componentInstance.tab()).toBe('identity');

    fixture.componentRef.setInput('id', 'ops-suite');
    fixture.detectChanges();
    await settle(fixture);

    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('نظام إدارة العمليات الميدانية');
    expect(fixture.componentInstance.tab()).toBe('about');
    expect(clearLabel).toHaveBeenCalledWith('/projects/wasly');
    expect(setLabel).toHaveBeenCalledWith('/projects/ops-suite', 'نظام إدارة العمليات الميدانية');
  });

  it('starts identity on the first button again after switching projects', async () => {
    const twoButtons = (id: string, name: string) => {
      const project = blankProject();
      project.id = id;
      project.name = localeText(name, name);
      project.identityButtons = [
        projectIdentityButton(localeText('أول', 'First'), localeText('', '')),
        projectIdentityButton(localeText('ثاني', 'Second'), localeText('', '')),
      ];
      return project;
    };
    const fixture = await render('one', {
      get: (id) => of(twoButtons(id, id === 'one' ? 'مشروع 1' : 'مشروع 2')),
    });
    const root: HTMLElement = fixture.nativeElement;
    openTab(fixture, 'الهوية الرقمية');
    (root.querySelectorAll('.detail-tabs__tab')[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.detail-tabs__tab')[1]?.classList.contains('is-active')).toBe(
      true,
    );

    fixture.componentRef.setInput('id', 'two');
    fixture.detectChanges();
    await settle(fixture);
    openTab(fixture, 'الهوية الرقمية');

    expect(root.querySelectorAll('.detail-tabs__tab')[0]?.classList.contains('is-active')).toBe(
      true,
    );
  });

  it('shows a toast when a gallery download fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const fixture = await render('wasly');
    const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
    openTab(fixture, 'الحلول ومعرض المشروع');
    const root: HTMLElement = fixture.nativeElement;
    const download = root.querySelector(
      '.detail-tile__btn:not(.detail-tile__btn--danger)',
    ) as HTMLButtonElement | null;
    expect(download?.getAttribute('aria-label')).toBeTruthy();

    download?.click();
    await settle(fixture);

    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'error', summary: 'تعذّر تنزيل الصورة.' }),
    );
  });

  // Delete icons stay local until a backend endpoint exists. Featuring is persisted.
  describe('temporary local actions', () => {
    const TAG = '[Projects details - TEMPORARY local action]';
    const img = (url: string) => ({
      ar: { imageName: 'x.png', imageUrl: url, imageUuid: null },
      en: { imageName: '', imageUrl: '', imageUuid: null },
    });
    const point = (title: string, url = '') => ({
      ...projectPoint(localeText(title, title), localeText()),
      image: url ? img(url) : projectPoint().image,
    });
    const build = () => {
      const project = {
        ...blankProject(),
        id: 'local',
        code: 'PRJ-LOCAL',
        name: localeText('مشروع محلي', 'Local project'),
        aboutCards: [point('بطاقة أ'), point('بطاقة ب')],
        challenges: [point('تحدي أ'), point('تحدي ب')],
        features: [point('ميزة أ'), point('ميزة ب')],
        tools: [1, 2].map((n) => ({
          ...projectMedia(),
          title: localeText(`أداة ${n}`, `Tool ${n}`),
          image: img(`/images/tool-${n}.png`),
        })),
        gallery: [1, 2].map((n) => ({
          ...projectGalleryImage(),
          image: img(`/images/g-${n}.png`),
        })),
        identityButtons: [
          {
            ...projectIdentityButton(localeText('هوية أ', 'A'), localeText('وصف أ', 'Body A')),
            images: [1, 2].map((n) => ({
              ...projectGalleryImage(),
              image: img(`/images/id-a-${n}.png`),
            })),
          },
          {
            ...projectIdentityButton(localeText('هوية ب', 'B'), localeText('', '')),
            images: [{ ...projectGalleryImage(), image: img('/images/id-b-1.png') }],
          },
        ],
      };
      const get = vi.fn<ProjectsService['get']>().mockImplementation(() => of(project));
      const setFeatured = vi
        .fn<ProjectsService['setFeatured']>()
        .mockImplementation((_id, featured) => of({ ...project, featured }));
      return { project, get, setFeatured };
    };
    const count = (root: HTMLElement, selector: string) => root.querySelectorAll(selector).length;
    const click = (root: HTMLElement, selector: string, index = 0) =>
      (root.querySelectorAll(selector)[index] as HTMLElement).click();

    let ask: ReturnType<typeof vi.spyOn>;
    let info: ReturnType<typeof vi.spyOn>;
    beforeEach(() => {
      ask = vi.spyOn(ConfirmDialog.prototype, 'ask').mockResolvedValue(true);
      info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    });
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('confirms featuring and unfeaturing, then persists both through the feature endpoint', async () => {
      const { project, get, setFeatured } = build();
      const fixture = await render('local', { get, setFeatured });
      const root: HTMLElement = fixture.nativeElement;
      const button = () => root.querySelector('button.detail-feature') as HTMLButtonElement;

      expect(button().textContent).toContain('تمييز المشروع');
      expect(button().getAttribute('aria-pressed')).toBe('false');
      expect(button().querySelector('.pi-star')).not.toBeNull();

      button().click();
      await settle(fixture);
      expect(ask).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'تميز المشروع',
          confirmLabel: 'تميز المشروع',
          featured: true,
        }),
      );
      expect(setFeatured).toHaveBeenCalledWith(project.id, true);
      expect(button().textContent).toContain('مشروع مميز');
      expect(button().getAttribute('aria-pressed')).toBe('true');
      expect(button().querySelector('.pi-star-fill')).not.toBeNull();

      button().click();
      await settle(fixture);
      expect(ask).toHaveBeenLastCalledWith(
        expect.objectContaining({
          title: 'إلغاء تميز المشروع',
          message: 'لن يظهر هذا المشروع ضمن قسم المشاريع المميزة في الموقع بعد الآن.',
          confirmLabel: 'إلغاء التميز',
        }),
      );
      expect(setFeatured).toHaveBeenCalledWith(project.id, false);
      expect(button().textContent).toContain('تمييز المشروع');
      expect(button().getAttribute('aria-pressed')).toBe('false');
      expect(get).toHaveBeenCalledTimes(1);
    });

    it('does not unfeature when the confirmation is cancelled', async () => {
      const { project, get, setFeatured } = build();
      project.featured = true;
      const fixture = await render('local', { get, setFeatured });
      const root: HTMLElement = fixture.nativeElement;
      const button = root.querySelector('button.detail-feature') as HTMLButtonElement;

      expect(button.textContent).toContain('مشروع مميز');
      ask.mockResolvedValue(false);
      button.click();
      await settle(fixture);

      expect(ask).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'إلغاء تميز المشروع',
          confirmLabel: 'إلغاء التميز',
        }),
      );
      expect(setFeatured).not.toHaveBeenCalled();
      expect(button.getAttribute('aria-pressed')).toBe('true');
    });

    it('hides the Featured button without the update permission', async () => {
      const { get } = build();
      const fixture = await render('local', { get }, ['projects.view']);
      expect(fixture.nativeElement.querySelector('button.detail-feature')).toBeNull();
    });

    it('does not remove anything when the confirmation is cancelled', async () => {
      ask.mockResolvedValue(false);
      const { get } = build();
      const fixture = await render('local', { get });
      const root: HTMLElement = fixture.nativeElement;

      click(root, '.detail-tabs__remove');
      await settle(fixture);

      expect(ask).toHaveBeenCalledTimes(1);
      expect(count(root, '.detail-tabs__item')).toBe(2);
      expect(info).not.toHaveBeenCalled();
    });

    it('asks with the project confirmation dialog in danger mode', async () => {
      const { get } = build();
      const fixture = await render('local', { get });
      click(fixture.nativeElement, '.detail-tabs__remove');
      await settle(fixture);

      expect(ask).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'حذف العنصر',
          message: 'هل تريد حذف هذا العنصر؟',
          danger: true,
        }),
      );
    });

    it('removes an about card after confirmation and logs it', async () => {
      const { project, get } = build();
      const fixture = await render('local', { get });
      const root: HTMLElement = fixture.nativeElement;

      click(root, '.detail-tabs__remove');
      await settle(fixture);

      expect(count(root, '.detail-tabs__item')).toBe(1);
      expect(root.textContent).toContain('بطاقة ب');
      expect(root.textContent).not.toContain('بطاقة أ');
      expect(info).toHaveBeenCalledWith(TAG, {
        action: 'delete',
        itemType: 'aboutCard',
        itemId: project.aboutCards[0].id,
        projectId: project.id,
        persisted: false,
      });
    });

    it.each([
      ['التحديات', 'challenge', 'challenges', 'تحدي ب'],
      ['خصائص المشروع', 'feature', 'features', 'ميزة ب'],
    ] as const)('removes a %s item after confirmation', async (tab, kind, key, kept) => {
      const { project, get } = build();
      const fixture = await render('local', { get });
      const root: HTMLElement = fixture.nativeElement;
      openTab(fixture, tab);

      click(root, '.detail-tabs__remove');
      await settle(fixture);

      expect(count(root, '.detail-tabs__item')).toBe(1);
      expect(root.textContent).toContain(kept);
      expect(info).toHaveBeenCalledWith(
        TAG,
        expect.objectContaining({
          itemType: kind,
          itemId: project[key][0].id,
          projectId: project.id,
        }),
      );
    });

    it('removes a tool tile after confirmation', async () => {
      const { project, get } = build();
      const fixture = await render('local', { get });
      const root: HTMLElement = fixture.nativeElement;
      openTab(fixture, 'التحديات');
      expect(count(root, '.project-detail__tool')).toBe(2);

      click(root, '.project-detail__tool .detail-tile__btn--danger');
      await settle(fixture);

      expect(count(root, '.project-detail__tool')).toBe(1);
      expect(root.textContent).toContain('أداة 2');
      expect(root.textContent).not.toContain('أداة 1');
      expect(info).toHaveBeenCalledWith(
        TAG,
        expect.objectContaining({ itemType: 'tool', itemId: project.tools[0].id }),
      );
    });

    it('removes a gallery image after confirmation, with the image wording', async () => {
      const { project, get } = build();
      const fixture = await render('local', { get });
      const root: HTMLElement = fixture.nativeElement;
      openTab(fixture, 'الحلول ومعرض');
      expect(count(root, '.project-detail__gallery--row .detail-tile')).toBe(2);

      click(root, '.project-detail__gallery--row .detail-tile__btn--danger');
      await settle(fixture);

      expect(ask).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'هل تريد حذف هذه الصورة؟' }),
      );
      expect(count(root, '.project-detail__gallery--row .detail-tile')).toBe(1);
      expect(info).toHaveBeenCalledWith(
        TAG,
        expect.objectContaining({ itemType: 'galleryImage', itemId: project.gallery[0].id }),
      );
    });

    it('shows identity in one panel and removes a button or an image locally', async () => {
      const { project, get } = build();
      const fixture = await render('local', { get });
      const root: HTMLElement = fixture.nativeElement;
      openTab(fixture, 'الهوية الرقمية');

      expect(count(root, '.detail-panel')).toBe(1);
      expect(count(root, '.detail-tabs__item')).toBe(2);
      expect(root.textContent).toContain('وصف أ');
      expect(count(root, '.project-detail__identity .detail-tile')).toBe(2);

      click(root, '.project-detail__identity .detail-tile__btn--danger');
      await settle(fixture);
      expect(count(root, '.project-detail__identity .detail-tile')).toBe(1);
      expect(info).toHaveBeenLastCalledWith(TAG, {
        action: 'delete',
        itemType: 'identityImage',
        itemId: project.identityButtons[0].images[0].id,
        parentId: project.identityButtons[0].id,
        projectId: project.id,
        persisted: false,
      });

      click(root, '.detail-tabs__remove');
      await settle(fixture);
      expect(count(root, '.detail-tabs__item')).toBe(1);
      expect(root.textContent).toContain('هوية ب');
      expect(root.textContent).not.toContain('وصف أ');
      expect(info).toHaveBeenLastCalledWith(
        TAG,
        expect.objectContaining({
          itemType: 'identityButton',
          itemId: project.identityButtons[0].id,
        }),
      );
    });

    it('drops the local changes when another project is loaded', async () => {
      const { get, setFeatured } = build();
      const fixture = await render('local', { get, setFeatured });
      const root: HTMLElement = fixture.nativeElement;
      (root.querySelector('button.detail-feature') as HTMLButtonElement).click();
      click(root, '.detail-tabs__remove');
      await settle(fixture);
      expect(count(root, '.detail-tabs__item')).toBe(1);

      fixture.componentRef.setInput('id', 'local-2');
      fixture.detectChanges();
      await settle(fixture);

      expect(count(root, '.detail-tabs__item')).toBe(2);
      expect(
        (root.querySelector('button.detail-feature') as HTMLElement).getAttribute('aria-pressed'),
      ).toBe('false');
    });

    it('uses a white surface for the features tab only', async () => {
      const { get } = build();
      const fixture = await render('local', { get });
      const root: HTMLElement = fixture.nativeElement;
      expect(root.querySelector('.detail-tabs--white')).toBeNull();

      openTab(fixture, 'خصائص المشروع');
      expect(root.querySelector('.detail-tabs--white')).not.toBeNull();
      openTab(fixture, 'التحديات');
      expect(root.querySelector('.detail-tabs--white')).toBeNull();
    });

    it('labels the item images like the Figma details', async () => {
      const aboutWithImage = { ...build().project, aboutCards: [point('بطاقة', '/images/a.png')] };
      const fixture = await render('local', { get: () => of(aboutWithImage) });
      expect(
        fixture.nativeElement.querySelector('.detail-tabs__media-label')?.textContent,
      ).toContain('خلفية الوصف');
    });
  });
});
