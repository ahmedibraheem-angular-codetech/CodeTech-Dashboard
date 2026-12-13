import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { FeatureCard } from '../../../../shared/components/feature-card/feature-card';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { firstValueFrom, map, NEVER, of, throwError, timer } from 'rxjs';

import { flushUi } from '../../../../../testing/flush-ui';
import { ApiError } from '../../../../core/http/api-error';
import { PROJECT_STEPS } from '../../constants/project-steps';
import { blankProject, localeText, type Project } from '../../models/project.model';
import { mapProjectDetail, toProjectWrite } from '../../services/project.mapper';
import { ProjectsMemoryService, projectDetailDto } from '../../testing/projects.memory';
import { ProjectsService } from '../../services/projects.service';
import { ProjectEditor } from './project-editor';

@Component({ template: '' })
class ProjectRouteStub {}

describe('ProjectEditor', () => {
  beforeEach(() => {
    vi.spyOn(ConfirmDialog.prototype, 'ask').mockResolvedValue(true);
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

  async function render(
    mode: 'create' | 'edit',
    id = '',
    api?: Pick<ProjectsService, 'get' | 'save'>,
  ) {
    TestBed.configureTestingModule({
      imports: [ProjectEditor],
      providers: [
        MessageService,
        { provide: ProjectsService, useClass: ProjectsMemoryService },
        provideRouter([
          { path: 'projects', component: ProjectRouteStub },
          { path: 'projects/:id', component: ProjectRouteStub },
        ]),
        {
          provide: ActivatedRoute,
          useValue: { data: of({ mode }), snapshot: { data: { mode } } },
        },
      ],
    });
    if (api) {
      TestBed.overrideProvider(ProjectsService, { useValue: api });
    }
    localStorage.setItem('codetech.language', 'ar');
    const fixture = TestBed.createComponent(ProjectEditor);
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    await settle(fixture);
    return fixture;
  }

  it('keeps seven wizard steps on create and blocks FAQ', async () => {
    const fixture = await render('create');
    const root: HTMLElement = fixture.nativeElement;
    const marks = [...root.querySelectorAll('.wizard__step')];

    expect(PROJECT_STEPS).toHaveLength(7);
    expect(marks).toHaveLength(7);
    expect(root.textContent).toContain('عن المشروع');
    expect(root.textContent).not.toContain('الأسئلة الشائعة');
    expect(root.querySelector('p-stepper.wizard')).not.toBeNull();
  });

  it('preserves bilingual names while navigating steps', async () => {
    const fixture = await render('create');
    const root: HTMLElement = fixture.nativeElement;
    const editor = fixture.componentInstance;

    enterName(root, 'مشروع تجريبي');
    switchToEnglish(root);
    fixture.detectChanges();
    enterName(root, 'Sample project');
    fixture.detectChanges();

    clickNext(root);
    fixture.detectChanges();
    expect(editor.step()).toBe(1);
    expect(editor.draft().name).toEqual(localeText('مشروع تجريبي', 'Sample project'));

    clickNext(root);
    fixture.detectChanges();
    expect(editor.step()).toBe(2);
    expect(editor.draft().name.ar).toBe('مشروع تجريبي');
    expect(editor.draft().name.en).toBe('Sample project');
  });

  it('returns to already reached wizard steps after going back', async () => {
    const fixture = await render('create');
    const root: HTMLElement = fixture.nativeElement;
    const editor = fixture.componentInstance;
    enterName(root, 'مشروع');
    switchToEnglish(root);
    fixture.detectChanges();
    enterName(root, 'Project');
    clickNext(root);
    fixture.detectChanges();
    clickNext(root);
    fixture.detectChanges();
    expect(editor.step()).toBe(2);

    const marks = () => [...root.querySelectorAll<HTMLButtonElement>('.wizard__step')];
    marks()[0]!.click();
    fixture.detectChanges();
    expect(editor.step()).toBe(0);
    expect(marks()[2]!.disabled).toBe(false);
    expect(marks()[3]!.disabled).toBe(true);

    marks()[2]!.click();
    fixture.detectChanges();
    expect(editor.step()).toBe(2);
    marks()[4]!.click();
    fixture.detectChanges();
    expect(editor.step()).toBe(2);
  });

  it('keeps the active item open when an earlier item tab is removed', async () => {
    const fixture = await render('edit', 'wasly');
    const editor = fixture.componentInstance;
    editor.select(4);
    fixture.detectChanges();
    expect(editor.stepId()).toBe('results');
    for (let added = 0; added < 2; added += 1) {
      fixture.nativeElement.querySelector('.add-row')?.click();
      fixture.detectChanges();
    }
    const cards = () => fixture.debugElement.queryAll(By.directive(FeatureCard));
    const activeIndex = () => cards().findIndex((card) => card.componentInstance.active());
    expect(cards()).toHaveLength(3);
    expect(activeIndex()).toBe(2);
    const activeId = editor.draft().results[2]!.id;

    cards()[0]!.componentInstance.removed.emit();
    fixture.detectChanges();

    expect(cards()).toHaveLength(2);
    expect(activeIndex()).toBe(1);
    expect(editor.draft().results[1]!.id).toBe(activeId);
  });

  it('stays on the first step until both names are filled', async () => {
    const fixture = await render('create');
    const root: HTMLElement = fixture.nativeElement;

    clickNext(root);
    fixture.detectChanges();
    expect(root.textContent).toContain('هذا الحقل مطلوب');
    expect(fixture.componentInstance.step()).toBe(0);

    enterName(root, 'مشروع');
    clickNext(root);
    fixture.detectChanges();
    expect(root.textContent).toContain('This Field Is Required');

    switchToEnglish(root);
    fixture.detectChanges();
    enterName(root, 'Project');
    clickNext(root);
    fixture.detectChanges();
    expect(fixture.componentInstance.step()).toBe(1);
  });

  it('switches to the English tab when the English name is missing', async () => {
    const fixture = await render('create');
    const root: HTMLElement = fixture.nativeElement;
    const editor = fixture.componentInstance;

    enterName(root, 'مشروع');
    clickNext(root);
    fixture.detectChanges();

    expect(editor.step()).toBe(0);
    expect(editor.locale()).toBe('en');
    expect(editor['invalidLocales']()).toEqual(['en']);
  });

  it('loads an existing project on edit and keeps nested collections', async () => {
    const fixture = await render('edit', 'wasly');
    const root: HTMLElement = fixture.nativeElement;
    const editor = fixture.componentInstance;

    expect(root.querySelector('app-page-tabs')).not.toBeNull();
    expect(root.querySelector('p-stepper')).toBeNull();
    expect(root.querySelector<HTMLInputElement>('input:not([type="file"])')?.value).toContain(
      'وصلني',
    );
    expect(editor.draft().categories.length).toBeGreaterThan(0);
    expect(editor.draft().gallery.length).toBeGreaterThan(0);
  });

  it('adds and removes gallery images without dropping the last one', async () => {
    const fixture = await render('create');
    const editor = fixture.componentInstance;

    editor.addGallery();
    editor.addGallery();
    expect(editor.draft().gallery).toHaveLength(3);

    editor.removeGallery(0);
    editor.removeGallery(0);
    editor.removeGallery(0);
    expect(editor.draft().gallery).toHaveLength(1);
  });

  it('keeps gallery and solutions images independent per locale tab', async () => {
    const fixture = await render('create');
    const editor = fixture.componentInstance;

    editor.useLocale('ar');
    editor.setGalleryImage(0, { name: 'ar-gal.png', url: 'blob:gal-ar' });
    editor.setSolutionsImage({ name: 'ar-sol.png', url: 'blob:sol-ar' });

    editor.useLocale('en');
    expect(editor.draft().gallery[0]?.image.en.imageUrl).toBe('');
    expect(editor.draft().solutionsImage.image.en.imageUrl).toBe('');
    editor.setGalleryImage(0, { name: 'en-gal.png', url: 'blob:gal-en' });
    editor.setSolutionsImage({ name: 'en-sol.png', url: 'blob:sol-en' });

    expect(editor.draft().gallery[0]?.image.ar.imageUrl).toBe('blob:gal-ar');
    expect(editor.draft().gallery[0]?.image.en.imageUrl).toBe('blob:gal-en');
    expect(editor.draft().solutionsImage.image.ar.imageUrl).toBe('blob:sol-ar');
    expect(editor.draft().solutionsImage.image.en.imageUrl).toBe('blob:sol-en');
  });

  it('keeps cover images per locale while single-file item images are shared by both tabs', async () => {
    const fixture = await render('create');
    const editor = fixture.componentInstance;

    editor.useLocale('ar');
    editor.setCover('cover', { name: 'ar-cover.png', url: 'blob:cover-ar' });
    editor.setPointImage('features', 0, { name: 'ar-feat.png', url: 'blob:feat-ar' });

    editor.useLocale('en');
    expect(editor.draft().cover.en.imageUrl).toBe('');
    expect(editor.draft().features[0]?.image.en.imageUrl).toBe('blob:feat-ar');

    editor.setCover('cover', { name: 'en-cover.png', url: 'blob:cover-en' });
    editor.setPointImage('features', 0, { name: 'en-feat.png', url: 'blob:feat-en' });

    expect(editor.draft().cover.ar).toMatchObject({
      imageName: 'ar-cover.png',
      imageUrl: 'blob:cover-ar',
    });
    expect(editor.draft().cover.en).toMatchObject({
      imageName: 'en-cover.png',
      imageUrl: 'blob:cover-en',
    });
    expect(editor.draft().features[0]?.image.ar).toMatchObject({
      imageName: 'en-feat.png',
      imageUrl: 'blob:feat-en',
    });
    expect(editor.draft().features[0]?.image.en).toMatchObject({
      imageName: 'en-feat.png',
      imageUrl: 'blob:feat-en',
    });

    editor.useLocale('ar');
    editor.clearCover('cover');
    expect(editor.draft().cover.ar.imageUrl).toBe('');
    expect(editor.draft().cover.en.imageUrl).toBe('blob:cover-en');
  });

  it('clears cover and gallery image slots without removing sibling entries', async () => {
    const fixture = await render('edit', 'wasly');
    const editor = fixture.componentInstance;

    editor.setGalleryImage(0, { name: 'a.jpg', url: 'blob:a' });
    editor.addGallery();
    editor.setGalleryImage(1, { name: 'b.jpg', url: 'blob:b' });
    expect(editor.draft().gallery).toHaveLength(3);

    editor.clearGalleryImage(0);
    expect(editor.draft().gallery[0]?.image.ar.imageUrl).toBe('');
    expect(editor.draft().gallery[1]?.image.ar.imageUrl).toBe('blob:b');
    expect(editor.draft().gallery).toHaveLength(3);

    editor.clearCover('cover');
    expect(editor.draft().cover.ar.imageUrl).toBe('');
    expect(editor.draft().cover.ar.imageName).toBe('');
    expect(editor.draft().thumb.ar.imageUrl.length).toBeGreaterThan(0);
  });

  it('adds and removes identity buttons without dropping the last entry', async () => {
    const fixture = await render('create');
    const editor = fixture.componentInstance;

    expect(editor.draft().identityButtons).toHaveLength(1);
    expect(editor.draft().identityButtons[0]?.images).toHaveLength(4);

    editor.addIdentityButton();
    editor.addIdentityButton();
    expect(editor.draft().identityButtons).toHaveLength(3);
    expect(editor.draft().identityButtons.every((button) => button.images.length === 4)).toBe(true);

    const secondId = editor.draft().identityButtons[1]?.id;
    editor.removeIdentityButton(0);
    expect(editor.draft().identityButtons).toHaveLength(2);
    expect(editor.draft().identityButtons[0]?.id).toBe(secondId);

    editor.removeIdentityButton(0);
    editor.removeIdentityButton(0);
    expect(editor.draft().identityButtons).toHaveLength(1);
    expect(editor.draft().identityButtons[0]?.images).toHaveLength(4);
  });

  it('updates identity title and body independently per locale', async () => {
    const fixture = await render('create');
    const editor = fixture.componentInstance;
    const root: HTMLElement = fixture.nativeElement;

    enterName(root, 'مشروع');
    switchToEnglish(root);
    fixture.detectChanges();
    enterName(root, 'Project');
    fixture.detectChanges();

    for (let step = 0; step < 5; step += 1) {
      clickNext(root);
      fixture.detectChanges();
    }
    expect(editor.stepId()).toBe('identity');

    editor.useLocale('ar');
    fixture.detectChanges();
    expect(root.textContent).toContain('الزر الأول');
    editor.setIdentityButtonText(0, 'title', inputEvent('عنوان الزر'));
    editor.setIdentityButtonText(0, 'body', inputEvent('وصف الزر'));
    editor.useLocale('en');
    fixture.detectChanges();
    expect(root.textContent).toContain('Button 1');
    expect(root.textContent).not.toContain('الزر الأول');
    editor.setIdentityButtonText(0, 'title', inputEvent('Button title'));
    editor.setIdentityButtonText(0, 'body', inputEvent('Button body'));

    expect(editor.draft().identityButtons[0]?.title).toEqual(
      localeText('عنوان الزر', 'Button title'),
    );
    expect(editor.draft().identityButtons[0]?.body).toEqual(localeText('وصف الزر', 'Button body'));
    expect(editor.identityButtonLabel(0)).toBe('Button 1');
  });

  it('renders identity buttons with the shared card, four uploads, and add action', async () => {
    const fixture = await render('create');
    const editor = fixture.componentInstance;
    const root: HTMLElement = fixture.nativeElement;

    enterName(root, 'مشروع');
    switchToEnglish(root);
    fixture.detectChanges();
    enterName(root, 'Project');
    fixture.detectChanges();
    editor.useLocale('ar');
    for (let step = 0; step < 5; step += 1) {
      clickNext(root);
      fixture.detectChanges();
    }

    expect(root.querySelectorAll('app-feature-card')).toHaveLength(1);
    expect(root.querySelectorAll('.identity-grid app-product-upload')).toHaveLength(4);
    expect(root.querySelectorAll('.identity-grid .uploader__mark--icon')).toHaveLength(0);
    expect(root.querySelector('.feature-card__tab')?.textContent).toContain('الزر الأول');
    expect(root.textContent).toContain('عنوان الهوية');
    expect(root.textContent).toContain('صيغة PNG,JPG. الحجم الأقصى 5 ميجابايت');
    expect(root.querySelector<HTMLTextAreaElement>('textarea')?.getAttribute('rows')).toBe('1');
    const remove = root.querySelector<HTMLButtonElement>('.feature-card__remove');
    expect(remove?.disabled).toBe(true);

    const add = root.querySelector<HTMLButtonElement>('.editor-section--identity .add-row');
    expect(add?.textContent?.trim()).toBe('إضافة زر آخر');
    expect(
      (add?.firstElementChild as HTMLElement | null)?.classList.contains('add-row__mark'),
    ).toBe(true);
    expect(add?.lastChild?.nodeType).toBe(Node.TEXT_NODE);
    add?.click();
    fixture.detectChanges();

    expect(root.querySelectorAll('app-feature-card')).toHaveLength(2);
    expect(root.querySelectorAll('.identity-grid app-product-upload')).toHaveLength(8);
    expect(
      [...root.querySelectorAll<HTMLButtonElement>('.feature-card__remove')].every(
        (item) => !item.disabled,
      ),
    ).toBe(true);
    expect([...root.querySelectorAll('.feature-card__tab')].at(1)?.textContent).toContain(
      'الزر الثاني',
    );
  });

  it('clears one identity image slot without affecting siblings or slot count', async () => {
    const fixture = await render('create');
    const editor = fixture.componentInstance;

    editor.setIdentityButtonImage(0, 0, { name: 'a.jpg', url: 'blob:a' });
    editor.setIdentityButtonImage(0, 1, { name: 'b.jpg', url: 'blob:b' });
    editor.setIdentityButtonImage(0, 2, { name: 'c.jpg', url: 'blob:c' });
    expect(editor.draft().identityButtons[0]?.images).toHaveLength(4);

    editor.clearIdentityButtonImage(0, 1);
    const images = editor.draft().identityButtons[0]?.images ?? [];
    expect(images).toHaveLength(4);
    expect(images[0]?.image.ar.imageUrl).toBe('blob:a');
    expect(images[1]?.image.ar.imageUrl).toBe('');
    expect(images[1]?.image.ar.imageName).toBe('');
    expect(images[2]?.image.ar.imageUrl).toBe('blob:c');
  });

  it('preserves identity draft data across step navigation and locale switches', async () => {
    const fixture = await render('create');
    const editor = fixture.componentInstance;
    const root: HTMLElement = fixture.nativeElement;

    enterName(root, 'مشروع');
    switchToEnglish(root);
    fixture.detectChanges();
    enterName(root, 'Project');
    fixture.detectChanges();

    editor.addIdentityButton();
    editor.useLocale('ar');
    editor.setIdentityButtonText(0, 'title', inputEvent('أول'));
    editor.useLocale('en');
    editor.setIdentityButtonText(0, 'title', inputEvent('First'));
    editor.setIdentityButtonImage(0, 0, { name: 'mark.jpg', url: 'blob:mark' });
    editor.useLocale('ar');

    for (let step = 0; step < 5; step += 1) {
      clickNext(root);
      fixture.detectChanges();
    }
    expect(editor.stepId()).toBe('identity');
    expect(editor.draft().identityButtons).toHaveLength(2);
    expect(editor.draft().identityButtons[0]?.title).toEqual(localeText('أول', 'First'));
    expect(editor.draft().identityButtons[0]?.images[0]?.image.en.imageUrl).toBe('blob:mark');
    expect(editor.draft().identityButtons[0]?.images[0]?.image.ar.imageUrl).toBe('blob:mark');

    clickNext(root);
    fixture.detectChanges();
    expect(editor.stepId()).toBe('seo');
    editor.previous();
    fixture.detectChanges();
    expect(editor.stepId()).toBe('identity');
    expect(editor.draft().identityButtons).toHaveLength(2);
    expect(editor.draft().identityButtons[0]?.title.en).toBe('First');
    expect(editor.draft().identityButtons[0]?.images).toHaveLength(4);
  });

  it('saves and reloads identity button data', async () => {
    const fixture = await render('create');
    const editor = fixture.componentInstance;
    const root: HTMLElement = fixture.nativeElement;
    const api = TestBed.inject(ProjectsService);

    enterName(root, 'هوية');
    switchToEnglish(root);
    fixture.detectChanges();
    enterName(root, 'Identity');
    fixture.detectChanges();

    editor.addIdentityButton();
    editor.useLocale('ar');
    editor.setIdentityButtonText(0, 'title', inputEvent('زر واحد'));
    editor.setIdentityButtonText(0, 'body', inputEvent('وصف الزر'));
    editor.useLocale('en');
    editor.setIdentityButtonText(0, 'title', inputEvent('One button'));
    editor.setIdentityButtonText(0, 'body', inputEvent('Button body'));
    editor.setIdentityButtonImage(0, 3, { name: 'slot.jpg', url: 'blob:slot' });

    for (let step = 0; step < 6; step += 1) {
      clickNext(root);
      fixture.detectChanges();
    }
    clickButton(root, 'إنهاء');
    await settle(fixture);

    const savedId = editor.draft().id;
    const reloaded = await firstValueFrom(api.get(savedId));
    expect(reloaded?.identityButtons).toHaveLength(2);
    expect(reloaded?.identityButtons[0]?.title).toEqual(localeText('زر واحد', 'One button'));
    expect(reloaded?.identityButtons[0]?.body).toEqual(localeText('وصف الزر', 'Button body'));
    expect(reloaded?.identityButtons[0]?.images[3]?.image.en.imageUrl).toBe('blob:slot');
    expect(reloaded?.identityButtons[0]?.images[3]?.image.ar.imageUrl).toBe('blob:slot');
    expect(reloaded?.identityButtons[0]?.images).toHaveLength(4);
    expect(reloaded?.identityButtons[1]?.images).toHaveLength(4);
  });

  it('creates a published project and navigates to the projects list', async () => {
    const fixture = await render('create');
    const root: HTMLElement = fixture.nativeElement;
    const api = TestBed.inject(ProjectsService);
    const router = TestBed.inject(Router);
    const before = (await firstValueFrom(api.list())).length;

    enterName(root, 'مشروع جديد');
    switchToEnglish(root);
    fixture.detectChanges();
    enterName(root, 'New project');
    fixture.detectChanges();

    for (let step = 0; step < 6; step += 1) {
      clickNext(root);
      fixture.detectChanges();
    }

    clickButton(root, 'إنهاء');
    await settle(fixture);

    const projects = await firstValueFrom(api.list());
    const created = projects.find((item) => item.name.ar === 'مشروع جديد');
    expect(projects).toHaveLength(before + 1);
    expect(created?.published).toBe(true);
    expect(created?.name.en).toBe('New project');
    expect(router.url).toBe('/projects');
  });

  it('shows an error and retries a failed edit load', async () => {
    let failed = true;
    const fixture = await render('edit', 'wasly', {
      get: () =>
        failed ? throwError(() => new Error('failed')) : of(named('wasly', 'بعد إعادة المحاولة')),
      save: () => timer(0).pipe(map(() => blankProject())),
    });
    const root: HTMLElement = fixture.nativeElement;

    expect(root.textContent).toContain('حدث خطأ');
    failed = false;
    clickButton(root, 'إعادة المحاولة');
    await settle(fixture);
    expect(root.querySelector<HTMLInputElement>('input:not([type="file"])')?.value).toBe(
      'بعد إعادة المحاولة',
    );
  });

  describe('unloaded records', () => {
    const unloaded = {
      missing: () => of(null),
      failed: () => throwError(() => new Error('offline')),
      loading: () => NEVER,
    };

    for (const [name, get] of Object.entries(unloaded)) {
      it(`cannot save, publish, or create a record while the edit page is ${name}`, async () => {
        const save = vi.fn((project: Project) => of(project));
        const fixture = await render('edit', 'wasly', { get, save });
        const root: HTMLElement = fixture.nativeElement;
        const editor = fixture.componentInstance;
        const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
        const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
        expect(editor.status()).toBe(
          name === 'loading' ? 'loading' : name === 'failed' ? 'error' : 'missing',
        );

        editor.saveDraft();
        editor.updatePublished(false);
        editor.updatePublished(true);
        editor.finish();
        for (const label of ['حفظ كمسودة', 'إلغاء النشر', 'حفظ التعديلات']) {
          clickButton(root, label);
        }
        await settle(fixture);

        expect(save).not.toHaveBeenCalled();
        expect(toast).not.toHaveBeenCalled();
        expect(navigate).not.toHaveBeenCalled();
        expect(editor.draft().id).toBe('');
      });
    }

    it('does not add a project to the list when an unknown id is saved', async () => {
      const fixture = await render('edit', 'does-not-exist');
      const root: HTMLElement = fixture.nativeElement;
      const api = TestBed.inject(ProjectsService);
      const before = await firstValueFrom(api.list());
      expect(fixture.componentInstance.status()).toBe('missing');

      for (const label of ['حفظ كمسودة', 'إلغاء النشر', 'حفظ التعديلات']) {
        clickButton(root, label);
      }
      await settle(fixture);

      expect(await firstValueFrom(api.list())).toEqual(before);
    });

    it('saves normally once a failed load has been retried successfully', async () => {
      let failed = true;
      const save = vi.fn((project: Project) => of(project));
      const fixture = await render('edit', 'wasly', {
        get: () =>
          failed ? throwError(() => new Error('failed')) : of(named('wasly', 'بعد إعادة المحاولة')),
        save,
      });
      const root: HTMLElement = fixture.nativeElement;
      clickButton(root, 'حفظ كمسودة');
      expect(save).not.toHaveBeenCalled();

      failed = false;
      clickButton(root, 'إعادة المحاولة');
      await settle(fixture);
      clickButton(root, 'حفظ كمسودة');
      await settle(fixture);

      expect(save).toHaveBeenCalledTimes(1);
      expect(save.mock.calls[0]?.[0]).toMatchObject({ id: 'wasly', published: false });
    });
  });

  describe('undo', () => {
    it('restores the loaded project after edits across steps, lists, images, SEO and locales', async () => {
      const fixture = await render('edit', 'wasly');
      const root: HTMLElement = fixture.nativeElement;
      const editor = fixture.componentInstance;
      const loaded = structuredClone(editor.draft());

      editor.useLocale('ar');
      editor.setField('name', inputEvent('اسم معدل'));
      editor.useLocale('en');
      editor.setField('summary', inputEvent('Changed summary'));
      editor.addPoint('challenges');
      editor.removePoint('categories', 0);
      editor.setPointImage('features', 0, { name: 'f.png', url: 'blob:feature' });
      editor.setGalleryImage(0, { name: 'g.png', url: 'blob:gallery' });
      editor.addIdentityButton();
      editor.setSeo('slug', inputEvent('changed-slug'));
      editor.setSeo('title', inputEvent('Changed SEO'));
      expect(editor.dirty()).toBe(true);

      clickButton(root, 'تراجع');
      await settle(fixture);

      expect(editor.draft()).toEqual(loaded);
      expect(editor.dirty()).toBe(false);
      expect(root.querySelector<HTMLInputElement>('input:not([type="file"])')?.value).toBe(
        loaded.name.en,
      );
    });

    it('does not share references with the restored snapshot', async () => {
      const fixture = await render('edit', 'wasly');
      const editor = fixture.componentInstance;
      const loadedName = editor.draft().name.ar;

      editor.setField('name', inputEvent('أول'));
      editor.undo();
      editor.setField('name', inputEvent('ثاني'));
      editor.undo();

      expect(editor.draft().name.ar).toBe(loadedName);
    });

    it('restores the last saved version instead of the first load', async () => {
      const fixture = await render('edit', 'wasly');
      const root: HTMLElement = fixture.nativeElement;
      const editor = fixture.componentInstance;

      editor.useLocale('ar');
      editor.setField('name', inputEvent('اسم محفوظ'));
      clickButton(root, 'حفظ كمسودة');
      await settle(fixture);
      editor.setField('name', inputEvent('اسم غير محفوظ'));
      editor.undo();

      expect(editor.draft().name.ar).toBe('اسم محفوظ');
    });

    it('tells the user when there is nothing to undo', async () => {
      const fixture = await render('edit', 'wasly');
      const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
      const before = fixture.componentInstance.draft();

      fixture.componentInstance.undo();

      expect(fixture.componentInstance.draft()).toBe(before);
      expect(toast).toHaveBeenCalledWith(expect.objectContaining({ severity: 'info' }));
    });
  });

  describe('leaving with unsaved changes', () => {
    it('leaves without asking when nothing changed', async () => {
      const fixture = await render('edit', 'wasly');
      const ask = vi.mocked(ConfirmDialog.prototype.ask);
      ask.mockClear();

      expect(await fixture.componentInstance.canLeave()).toBe(true);
      expect(ask).not.toHaveBeenCalled();
    });

    it('asks before dropping unsaved changes and respects the answer', async () => {
      const fixture = await render('create');
      const editor = fixture.componentInstance;
      const ask = vi.mocked(ConfirmDialog.prototype.ask);
      editor.setField('name', inputEvent('مشروع'));

      ask.mockResolvedValueOnce(false);
      expect(await editor.canLeave()).toBe(false);
      ask.mockResolvedValueOnce(true);
      expect(await editor.canLeave()).toBe(true);
    });

    it('does not ask again after a successful save navigates away', async () => {
      const fixture = await render('edit', 'wasly');
      const root: HTMLElement = fixture.nativeElement;
      const editor = fixture.componentInstance;
      editor.setField('name', inputEvent('اسم'));
      clickButton(root, 'حفظ التعديلات');
      await settle(fixture);
      const ask = vi.mocked(ConfirmDialog.prototype.ask);
      ask.mockClear();

      expect(await editor.canLeave()).toBe(true);
      expect(ask).not.toHaveBeenCalled();
    });
  });

  describe('slug', () => {
    it('keeps one slug in sync between the Arabic and English tabs on create', async () => {
      const fixture = await render('create');
      const editor = fixture.componentInstance;

      editor.useLocale('ar');
      editor.setSeo('slug', inputEvent('arabic-tab-slug'));
      expect(editor.draft().seo.slug).toEqual(localeText('arabic-tab-slug', 'arabic-tab-slug'));

      editor.useLocale('en');
      editor.setSeo('slug', inputEvent('english-tab-slug'));
      expect(editor.draft().seo.slug).toEqual(localeText('english-tab-slug', 'english-tab-slug'));
    });

    it('saves an Arabic-tab slug edit over the loaded value on edit', async () => {
      const save = vi.fn((project: Project) => of(project));
      const loaded = {
        ...named('wasly', 'وصلني'),
        seo: { ...blankProject().seo, slug: localeText('old-slug', 'old-slug') },
      };
      const fixture = await render('edit', 'wasly', { get: () => of(loaded), save });
      const editor = fixture.componentInstance;

      editor.useLocale('ar');
      editor.setSeo('slug', inputEvent('new-slug'));
      editor.saveDraft();
      await settle(fixture);

      expect(save.mock.calls[0]?.[0].seo.slug).toEqual(localeText('new-slug', 'new-slug'));
    });

    it('rejects uppercase slugs on either tab', async () => {
      const fixture = await render('create');
      const editor = fixture.componentInstance;
      editor.useLocale('en');
      editor.setSeo('slug', inputEvent('Bad-Slug'));
      expect(editor.slugInvalid()).toBe(true);
      editor.useLocale('ar');
      expect(editor.slugInvalid()).toBe(true);
    });
  });

  describe('upload preview lifecycle', () => {
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    let created = 0;
    let revoke: ReturnType<typeof vi.fn<(url: string) => void>>;

    beforeEach(() => {
      created = 0;
      revoke = vi.fn<(url: string) => void>();
      URL.createObjectURL = () => `blob:project/${(created += 1)}`;
      URL.revokeObjectURL = revoke;
    });

    afterEach(() => {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    });

    it('keeps a picked cover previewable after leaving and returning to its step, then clears it', async () => {
      const fixture = await render('edit', 'wasly');
      const root: HTMLElement = fixture.nativeElement;
      const editor = fixture.componentInstance;

      pickFile(root, '.editor-section--cover input[type="file"]', 'cover.png');
      await settle(fixture);
      const url = editor.draft().cover.ar.imageUrl;
      expect(url).toBe('blob:project/1');

      editor.select(1);
      await settle(fixture);
      editor.select(0);
      await settle(fixture);

      expect(revoke).not.toHaveBeenCalled();
      expect(editor.draft().cover.ar.imageUrl).toBe(url);
      expect(
        root.querySelector('.editor-section--cover img.uploader__preview')?.getAttribute('src'),
      ).toBe(url);

      root.querySelector<HTMLButtonElement>('.editor-section--cover .uploader__clear')?.click();
      await settle(fixture);

      expect(revoke).toHaveBeenCalledTimes(1);
      expect(revoke).toHaveBeenCalledWith(url);
      expect(editor.draft().cover.ar.imageUrl).toBe('');
    });

    it('revokes previews created after load when undo restores the saved images', async () => {
      const fixture = await render('edit', 'wasly');
      const root: HTMLElement = fixture.nativeElement;
      const editor = fixture.componentInstance;
      const savedCover = editor.draft().cover.ar.imageUrl;

      pickFile(root, '.editor-section--cover input[type="file"]', 'unsaved.png');
      await settle(fixture);
      expect(editor.draft().cover.ar.imageUrl).toBe('blob:project/1');

      editor.undo();
      await settle(fixture);

      expect(revoke).toHaveBeenCalledTimes(1);
      expect(revoke).toHaveBeenCalledWith('blob:project/1');
      expect(editor.draft().cover.ar.imageUrl).toBe(savedCover);
    });

    it('revokes only the replaced cover', async () => {
      const fixture = await render('edit', 'wasly');
      const root: HTMLElement = fixture.nativeElement;
      const editor = fixture.componentInstance;

      pickFile(root, '.editor-section--cover input[type="file"]', 'first.png');
      await settle(fixture);
      pickFile(root, '.editor-section--cover input[type="file"]', 'second.png');
      await settle(fixture);

      expect(revoke).toHaveBeenCalledTimes(1);
      expect(revoke).toHaveBeenCalledWith('blob:project/1');
      expect(editor.draft().cover.ar.imageUrl).toBe('blob:project/2');
    });

    it('revokes a newly selected unsaved cover when the editor is closed', async () => {
      const fixture = await render('edit', 'wasly');
      const editor = fixture.componentInstance;
      pickFile(fixture.nativeElement, '.editor-section--cover input[type="file"]', 'cover.png');
      await settle(fixture);
      const url = editor.draft().cover.ar.imageUrl;
      fixture.destroy();
      expect(revoke).toHaveBeenCalledTimes(1);
      expect(revoke).toHaveBeenCalledWith(url);
    });

    it('keeps a saved cover after closing an editor that did not change it', async () => {
      const fixture = await render('edit', 'wasly');
      const root: HTMLElement = fixture.nativeElement;
      const api = TestBed.inject(ProjectsService);
      pickFile(root, '.editor-section--cover input[type="file"]', 'saved.png');
      await settle(fixture);
      clickButton(root, 'حفظ كمسودة');
      await settle(fixture);
      const saved = (await firstValueFrom(api.get('wasly')))?.cover.ar.imageUrl;
      fixture.destroy();
      expect(revoke).not.toHaveBeenCalled();
      expect((await firstValueFrom(api.get('wasly')))?.cover.ar.imageUrl).toBe(saved);
    });

    it('does not break a saved cover when an unsaved edit replaces or clears it', async () => {
      const fixture = await render('edit', 'wasly');
      const root: HTMLElement = fixture.nativeElement;
      const editor = fixture.componentInstance;
      const api = TestBed.inject(ProjectsService);

      pickFile(root, '.editor-section--cover input[type="file"]', 'saved.png');
      await settle(fixture);
      clickButton(root, 'حفظ كمسودة');
      await settle(fixture);
      const saved = editor.draft().cover.ar.imageUrl;
      expect((await firstValueFrom(api.get('wasly')))?.cover.ar.imageUrl).toBe(saved);

      pickFile(root, '.editor-section--cover input[type="file"]', 'unsaved.png');
      await settle(fixture);
      expect(revoke).not.toHaveBeenCalled();
      expect((await firstValueFrom(api.get('wasly')))?.cover.ar.imageUrl).toBe(saved);

      root.querySelector<HTMLButtonElement>('.editor-section--cover .uploader__clear')?.click();
      await settle(fixture);

      expect(revoke).toHaveBeenCalledTimes(1);
      expect(revoke).toHaveBeenCalledWith('blob:project/2');
      expect((await firstValueFrom(api.get('wasly')))?.cover.ar.imageUrl).toBe(saved);
      expect(editor.draft().cover.ar.imageUrl).toBe('');
    });

    it('revokes the previous cover once a later save no longer uses it, and keeps the new one after close', async () => {
      const fixture = await render('edit', 'wasly');
      const root: HTMLElement = fixture.nativeElement;
      const api = TestBed.inject(ProjectsService);

      pickFile(root, '.editor-section--cover input[type="file"]', 'first.png');
      await settle(fixture);
      clickButton(root, 'حفظ كمسودة');
      await settle(fixture);
      const first = (await firstValueFrom(api.get('wasly')))?.cover.ar.imageUrl;

      pickFile(root, '.editor-section--cover input[type="file"]', 'second.png');
      await settle(fixture);
      clickButton(root, 'حفظ كمسودة');
      await settle(fixture);

      expect(revoke).toHaveBeenCalledWith(first);
      expect((await firstValueFrom(api.get('wasly')))?.cover.ar.imageUrl).toBe('blob:project/2');

      fixture.destroy();
      expect(revoke).toHaveBeenCalledTimes(1);
      expect((await firstValueFrom(api.get('wasly')))?.cover.ar.imageUrl).toBe('blob:project/2');
    });
  });

  describe('tools attachment row', () => {
    it('renders the tool image as an attachment row below the dropzone and clears it on click', async () => {
      const fixture = await render('edit', 'wasly');
      const root: HTMLElement = fixture.nativeElement;
      const editor = fixture.componentInstance;

      editor.select(1);
      await settle(fixture);
      expect(editor.stepId()).toBe('challenges');

      editor.setMediaImage('tools', 0, { name: 'figma-logo.png', url: 'blob:tool-1' });
      await settle(fixture);

      const toolsSection = root.querySelectorAll('app-project-challenges-step .editor-section')[1]!;
      expect(toolsSection.querySelector('label.uploader img.uploader__preview')).toBeNull();
      const attachment = toolsSection.querySelector('.uploader-file');
      expect(attachment).not.toBeNull();
      expect(attachment?.querySelector('.uploader__preview')?.getAttribute('src')).toBe(
        'blob:tool-1',
      );
      expect(attachment?.querySelector('.uploader-file__name')?.textContent?.trim()).toBe(
        'figma-logo.png',
      );

      attachment?.querySelector<HTMLButtonElement>('.uploader__clear')?.click();
      await settle(fixture);

      expect(toolsSection.querySelector('.uploader-file')).toBeNull();
      expect(editor.draft().tools[0]?.image.ar.imageUrl).toBe('');
    });
  });

  describe('overview cards', () => {
    const loaded = () => mapProjectDetail(projectDetailDto(7));

    it('shows the subject input in create mode only', async () => {
      const subject = (root: HTMLElement) =>
        root.querySelector('app-project-info-step .field--subject');

      const created = await render('create');
      expect(subject(created.nativeElement)).not.toBeNull();
      TestBed.resetTestingModule();

      const edited = await render('edit', '7', {
        get: () => of(loaded()),
        save: (project: Project) => of(project),
      });
      expect(subject(edited.nativeElement)).toBeNull();
    });

    it('saves the subject loaded from the API untouched when editing', async () => {
      const save = vi.fn((project: Project) => of(project));
      const fixture = await render('edit', '7', { get: () => of(loaded()), save });
      const editor = fixture.componentInstance;

      editor.finish();
      await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(1));
      expect(toProjectWrite(save.mock.calls[0]![0]).overview_cards?.[0]).toEqual(
        expect.objectContaining({
          id: 21,
          subject: { ar: 'موضوع', en: 'Subject' },
          title: { ar: 'لماذا هذا المشروع', en: 'Why this project' },
        }),
      );
    });

    it('shows overview_cards description errors on the description field and clears them on input', async () => {
      const save = vi.fn(() =>
        throwError(
          () =>
            new ApiError(422, 'invalid', {
              'overview_cards.0.description.en': ['Description is required'],
            }),
        ),
      );
      const fixture = await render('edit', '7', { get: () => of(loaded()), save });
      const editor = fixture.componentInstance;
      const root: HTMLElement = fixture.nativeElement;

      editor.finish();
      await vi.waitFor(() => expect(editor.locale()).toBe('en'));
      fixture.detectChanges();
      expect(editor.aboutBodyError(0)).toBe('Description is required');
      expect(editor.aboutTitleError(0)).toBe('');
      const card = root.querySelector('.editor-section--tabs app-feature-card');
      expect(card?.textContent).toContain('Description is required');

      editor.setPoint('aboutCards', 0, 'body', inputEvent('Updated overview'));
      fixture.detectChanges();
      expect(editor.aboutBodyError(0)).toBe('');
      expect(card?.textContent).not.toContain('Description is required');
    });

    it('clears only the English description error of the edited card and keeps the Arabic and other-card errors', async () => {
      const base = loaded();
      const twoCards: Project = {
        ...base,
        aboutCards: [base.aboutCards[0]!, { ...base.aboutCards[0]!, id: '22' }],
      };
      const save = vi.fn(() =>
        throwError(
          () =>
            new ApiError(422, 'invalid', {
              'overview_cards.0.description.ar': ['Arabic description is invalid'],
              'overview_cards.0.description.en': ['English description is invalid'],
              'overview_cards.1.description.en': ['Second card is invalid'],
            }),
        ),
      );
      const fixture = await render('edit', '7', { get: () => of(twoCards), save });
      const editor = fixture.componentInstance;

      editor.finish();
      await vi.waitFor(() => expect(Object.keys(editor.serverErrors())).toHaveLength(3));
      editor.useLocale('en');
      expect(editor.aboutBodyError(0)).toBe('English description is invalid');
      expect(editor.aboutBodyError(1)).toBe('Second card is invalid');

      editor.setPoint('aboutCards', 0, 'body', inputEvent('Fixed English overview'));

      expect(Object.keys(editor.serverErrors()).sort()).toEqual([
        'overview_cards.0.description.ar',
        'overview_cards.1.description.en',
      ]);
      expect(editor.aboutBodyError(0)).toBe('');
      expect(editor.aboutBodyError(1)).toBe('Second card is invalid');

      editor.useLocale('ar');
      expect(editor.aboutBodyError(0)).toBe('Arabic description is invalid');
      expect(editor.serverErrors()['overview_cards.0.description.ar']).toEqual([
        'Arabic description is invalid',
      ]);
    });

    it('keeps short_description errors on the other point lists', async () => {
      const save = vi.fn(() =>
        throwError(
          () =>
            new ApiError(422, 'invalid', {
              'challenges.0.short_description.ar': ['Challenge text is required'],
              'results.0.value.ar': ['Result value is required'],
            }),
        ),
      );
      const fixture = await render('edit', '7', { get: () => of(loaded()), save });
      const editor = fixture.componentInstance;

      editor.finish();
      await vi.waitFor(() => expect(save).toHaveBeenCalled());
      expect(editor.challengeBodyError(0)).toBe('Challenge text is required');
      expect(editor.resultBodyError(0)).toBe('Result value is required');
      expect(editor.aboutBodyError(0)).toBe('');
    });
  });
});

function enterName(root: HTMLElement, value: string): void {
  const name = root.querySelector<HTMLInputElement>('input:not([type="file"])');
  if (!name) {
    throw new Error('Project name field is missing');
  }
  name.value = value;
  name.dispatchEvent(new Event('input'));
}

function inputEvent(value: string): Event {
  const input = document.createElement('input');
  input.value = value;
  const event = new Event('input', { bubbles: true });
  Object.defineProperty(event, 'target', { value: input });
  return event;
}

function switchToEnglish(root: HTMLElement): void {
  const english = [...root.querySelectorAll<HTMLButtonElement>('.locale-switch__option')].find(
    (item) => item.textContent?.includes('English'),
  );
  if (!english) {
    throw new Error('English locale tab is missing');
  }
  english.click();
}

function clickNext(root: HTMLElement): void {
  const next = root.querySelector<HTMLButtonElement>('.editor-nav--next');
  if (!next) {
    throw new Error('Next button is missing');
  }
  next.click();
}

function button(root: HTMLElement, label: string): HTMLButtonElement {
  const match = [...root.querySelectorAll('p-button')].find(
    (item) => item.textContent?.trim() === label,
  );
  const inner = match?.querySelector('button');
  if (!inner) {
    throw new Error(`Button "${label}" is missing`);
  }
  return inner;
}

function clickButton(root: HTMLElement, label: string): void {
  button(root, label).click();
}

async function settle(fixture: { whenStable: () => Promise<unknown>; detectChanges: () => void }) {
  await flushUi(fixture);
}

function named(id: string, arabic: string): Project {
  return { ...blankProject(), id, published: true, name: localeText(arabic, arabic) };
}

function pickFile(root: HTMLElement, selector: string, name: string): void {
  const input = root.querySelector<HTMLInputElement>(selector);
  if (!input) {
    throw new Error(`File input "${selector}" is missing`);
  }
  Object.defineProperty(input, 'files', {
    value: [new File([new Uint8Array([1])], name, { type: 'image/png' })],
    configurable: true,
  });
  input.dispatchEvent(new Event('change'));
}
