import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { firstValueFrom, map, NEVER, of, Subject, throwError, timer } from 'rxjs';

import { API_LATENCY_MS } from '../../../../core/config/latency';
import { ApiError } from '../../../../core/http/api-error';
import { flushUi } from '../../../../../testing/flush-ui';
import { PRODUCT_STEPS } from '../../constants/product-steps';
import { blankProduct, localeText, type Product } from '../../models/product.model';
import { ProductsMemoryService } from '../../testing/products.memory';
import { ProductsService } from '../../services/products.service';
import { ProductEditor } from './product-editor';

@Component({ template: '' })
class ProductRouteStub {}

describe('ProductEditor', () => {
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
    api?: Pick<ProductsService, 'get' | 'save'>,
  ) {
    TestBed.configureTestingModule({
      imports: [ProductEditor],
      providers: [
        MessageService,
        { provide: API_LATENCY_MS, useValue: 0 },
        { provide: ProductsService, useClass: ProductsMemoryService },
        provideRouter([
          { path: 'products', component: ProductRouteStub },
          { path: 'products/:id', component: ProductRouteStub },
        ]),
        {
          provide: ActivatedRoute,
          useValue: { data: of({ mode }), snapshot: { data: { mode } } },
        },
      ],
    });
    if (api) {
      TestBed.overrideProvider(ProductsService, { useValue: api });
    }
    localStorage.setItem('codetech.language', 'ar');
    const fixture = TestBed.createComponent(ProductEditor);
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    await flushUi(fixture);
    return fixture;
  }

  it('keeps a stepper on the create flow', async () => {
    const fixture = await render('create');
    const root: HTMLElement = fixture.nativeElement;

    expect(root.querySelector('p-stepper.wizard')).not.toBeNull();
    expect(root.querySelector('.section-tabs')).toBeNull();
    expect(root.textContent).toContain('التالي');

    enterName(root, 'منتج تجريبي');
    fixture.detectChanges();
    [...root.querySelectorAll<HTMLButtonElement>('.locale-switch__option')]
      .find((button) => button.textContent?.includes('English'))
      ?.click();
    fixture.detectChanges();
    enterName(root, 'Sample product');
    fixture.detectChanges();

    root.querySelector<HTMLButtonElement>('.editor-nav--next')?.click();
    fixture.detectChanges();

    const marks = [...root.querySelectorAll<HTMLButtonElement>('.wizard__step')];
    expect(marks[0]?.classList.contains('is-done')).toBe(true);
    expect(marks[0]?.querySelector('.pi-check')).not.toBeNull();
    expect(marks[1]?.classList.contains('is-done')).toBe(false);

    marks[0]?.click();
    fixture.detectChanges();
    expect(marks[0]?.classList.contains('is-done')).toBe(false);
    expect(marks[0]?.querySelector('.pi-check')).toBeNull();
  });

  it('switches form copy with the Arabic and English locale tab', async () => {
    const fixture = await render('create');
    const root: HTMLElement = fixture.nativeElement;

    expect(root.textContent).toContain('عنوان المنتج');
    expect(root.textContent).toContain('مميزات المنتج');

    const english = [...root.querySelectorAll<HTMLButtonElement>('.locale-switch__option')].find(
      (button) => button.textContent?.includes('English'),
    );
    english?.click();
    fixture.detectChanges();

    expect(document.documentElement.dir).toBe('rtl');
    expect(root.querySelector('.editor-card')?.getAttribute('dir')).toBe('ltr');
    expect(root.textContent).toContain('إضافة منتج جديد');
    expect(root.textContent).not.toContain('Add A New Product');
    expect(root.textContent).toContain('Product Title');
    expect(root.textContent).toContain('Product Features');
    expect(root.textContent).toContain('Add A Feature');
  });

  it('uses tabs on the edit flow and keeps the product name', async () => {
    const fixture = await render('edit', 'info-system');
    const root: HTMLElement = fixture.nativeElement;

    expect(root.querySelector('app-page-tabs')).not.toBeNull();
    expect(root.querySelector('p-stepper')).toBeNull();
    expect(root.querySelector<HTMLInputElement>('input:not([type="file"])')?.value).toBe(
      'نظام إدارة خدمات تقنية المعلومات',
    );

    const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    tabs[2]?.click();
    fixture.detectChanges();
    expect(root.textContent).toContain('ما يقدمه المنتج');
    tabs[0]?.click();
    fixture.detectChanges();
    const name = root.querySelector<HTMLInputElement>('input:not([type="file"])');
    expect(name?.value).toBe('نظام إدارة خدمات تقنية المعلومات');
  });

  it('stays on the first step until both names are filled', async () => {
    const fixture = await render('create');
    const root: HTMLElement = fixture.nativeElement;

    clickNext(root);
    fixture.detectChanges();
    expect(root.textContent).toContain('هذا الحقل مطلوب');
    expect(root.querySelector('.wizard__step.is-done')).toBeNull();

    enterName(root, 'منتج تجريبي');
    clickNext(root);
    fixture.detectChanges();
    expect(root.textContent).toContain('This Field Is Required');
    expect(root.querySelector('.wizard__step.is-done')).toBeNull();

    switchToEnglish(root);
    fixture.detectChanges();
    enterName(root, 'Sample product');
    clickNext(root);
    fixture.detectChanges();

    expect(root.textContent).not.toContain('هذا الحقل مطلوب');
    expect(root.querySelector('.wizard__step.is-done')).not.toBeNull();
  });

  it('switches to the English tab and marks it when the English name is missing', async () => {
    const fixture = await render('create');
    const root: HTMLElement = fixture.nativeElement;
    const editor = fixture.componentInstance;

    enterName(root, 'منتج تجريبي');
    clickNext(root);
    fixture.detectChanges();

    expect(editor.step()).toBe(0);
    expect(editor.locale()).toBe('en');
    expect(editor['invalidLocales']()).toEqual(['en']);
    expect(root.querySelector('.locale-switch__error')).not.toBeNull();
  });

  it('keeps the published flag on edit save and can draft or publish without leaving', async () => {
    const fixture = await render('edit', 'info-system');
    const root: HTMLElement = fixture.nativeElement;
    const api = TestBed.inject(ProductsService);
    const router = TestBed.inject(Router);

    clickButton(root, 'حفظ كمسودة');
    await settle(fixture);
    expect((await firstValueFrom(api.get('info-system')))?.published).toBe(false);
    expect(root.textContent).toContain('نشر');
    expect(router.url).toBe('/');

    clickButton(root, 'نشر');
    await settle(fixture);
    expect((await firstValueFrom(api.get('info-system')))?.published).toBe(true);
    expect(root.textContent).toContain('إلغاء النشر');
    expect(router.url).toBe('/');

    clickButton(root, 'حفظ التعديلات');
    await settle(fixture);
    expect((await firstValueFrom(api.get('info-system')))?.published).toBe(true);
    expect(router.url).toBe('/products');
  });

  it('creates one published product when finish is clicked twice', async () => {
    const fixture = await render('create');
    const root: HTMLElement = fixture.nativeElement;
    const api = TestBed.inject(ProductsService);
    const router = TestBed.inject(Router);
    const before = (await firstValueFrom(api.list())).length;

    enterName(root, 'منتج جديد');
    fixture.detectChanges();
    switchToEnglish(root);
    fixture.detectChanges();
    enterName(root, 'New product');
    fixture.detectChanges();
    [...root.querySelectorAll<HTMLButtonElement>('.locale-switch__option')]
      .find((item) => item.textContent?.includes('عربي'))
      ?.click();
    fixture.detectChanges();
    for (let step = 0; step < 7; step += 1) {
      clickNext(root);
      fixture.detectChanges();
    }

    const finish = button(root, 'إنهاء');
    finish.click();
    finish.click();
    await settle(fixture);

    const products = await firstValueFrom(api.list());
    const created = products.filter((item) => item.name.ar === 'منتج جديد');
    expect(products).toHaveLength(before + 1);
    expect(created).toHaveLength(1);
    expect(created[0]?.published).toBe(true);
    expect(created[0]?.name.en).toBe('New product');
    expect(router.url).toBe('/products');
  });

  it('ignores a stale product load when the id changes', async () => {
    const pending: Subject<Product | null>[] = [];
    const fixture = await render('edit', 'old-id', {
      get: () => {
        const result = new Subject<Product | null>();
        pending.push(result);
        return result.asObservable();
      },
      save: () => timer(0).pipe(map(() => blankProduct())),
    });
    const root: HTMLElement = fixture.nativeElement;
    expect(pending).toHaveLength(1);

    fixture.componentRef.setInput('id', 'new-id');
    fixture.detectChanges();
    await settle(fixture);
    expect(pending).toHaveLength(2);

    pending[1]?.next(named('new-id', 'المنتج الجديد'));
    pending[1]?.complete();
    pending[0]?.next(named('old-id', 'المنتج القديم'));
    pending[0]?.complete();
    await settle(fixture);

    expect(root.querySelector<HTMLInputElement>('input:not([type="file"])')?.value).toBe(
      'المنتج الجديد',
    );
  });

  it('shows an error and loads the product again from retry', async () => {
    let failed = true;
    const fixture = await render('edit', 'info-system', {
      get: () =>
        failed
          ? throwError(() => new Error('failed'))
          : of(named('info-system', 'بعد إعادة المحاولة')),
      save: () => timer(0).pipe(map(() => blankProduct())),
    });
    const root: HTMLElement = fixture.nativeElement;

    expect(root.textContent).toContain('حدث خطأ');
    expect(root.querySelector('input:not([type="file"])')).toBeNull();

    failed = false;
    clickButton(root, 'إعادة المحاولة');
    await settle(fixture);

    expect(root.textContent).not.toContain('حدث خطأ');
    expect(root.querySelector<HTMLInputElement>('input:not([type="file"])')?.value).toBe(
      'بعد إعادة المحاولة',
    );
  });

  it('stores the stats answer field on value for both locales', async () => {
    const fixture = await render('create');
    const editor = fixture.componentInstance;
    const root: HTMLElement = fixture.nativeElement;

    editor.useLocale('ar');
    editor.setStat(0, 'label', inputEvent('شركات تستخدم النظام'));
    editor.setStat(0, 'value', inputEvent('+10'));
    fixture.detectChanges();

    expect(editor.draft().stats[0]?.label.ar).toBe('شركات تستخدم النظام');
    expect(editor.draft().stats[0]?.value.ar).toBe('+10');
    expect(editor.draft().stats[0]?.body.ar).toBe('');

    const answer = root.querySelector<HTMLTextAreaElement>('.editor-section--stats textarea');
    expect(answer?.value).toBe('+10');

    editor.useLocale('en');
    editor.setStat(0, 'value', inputEvent('10+'));
    fixture.detectChanges();

    expect(editor.draft().stats[0]?.value).toEqual({ ar: '+10', en: '10+' });
    expect(editor.draft().stats[0]?.body).toEqual({ ar: '', en: '' });
  });

  it('keeps cover and feature images independent per locale tab', async () => {
    const fixture = await render('create');
    const editor = fixture.componentInstance;

    editor.useLocale('ar');
    editor.setCover('cover', { name: 'ar-cover.png', url: 'blob:cover-ar' });
    editor.setPointImage('features', 0, { name: 'ar-feat.png', url: 'blob:feat-ar' });

    editor.useLocale('en');
    expect(editor.draft().cover.en.imageUrl).toBe('');
    expect(editor.draft().features[0]?.image.en.imageUrl).toBe('');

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
      imageName: 'ar-feat.png',
      imageUrl: 'blob:feat-ar',
    });
    expect(editor.draft().features[0]?.image.en).toMatchObject({
      imageName: 'en-feat.png',
      imageUrl: 'blob:feat-en',
    });
  });

  it('removes a sector and a unit point and keeps the last one', async () => {
    const fixture = await render('edit', 'info-system');
    const root: HTMLElement = fixture.nativeElement;
    const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];

    tabs[1]?.click();
    fixture.detectChanges();
    const sectors = () => [
      ...(root
        .querySelectorAll('.editor-section--soft')[0]
        ?.querySelectorAll<HTMLButtonElement>('.feature-card__remove') ?? []),
    ];
    expect(sectors()).toHaveLength(8);
    while (sectors().length > 1) {
      sectors()[0]?.click();
      fixture.detectChanges();
    }
    expect(sectors()).toHaveLength(1);
    expect(sectors()[0]?.disabled).toBe(true);

    tabs[4]?.click();
    fixture.detectChanges();
    const points = () => [
      ...(root
        .querySelector('.unit-grid')
        ?.querySelectorAll<HTMLButtonElement>('.feature-card__remove') ?? []),
    ];
    expect(points()).toHaveLength(4);
    while (points().length > 1) {
      points()[0]?.click();
      fixture.detectChanges();
    }
    expect(points()).toHaveLength(1);
    expect(points()[0]?.disabled).toBe(true);
  });

  describe('unloaded records', () => {
    const unloaded = {
      missing: () => of(null),
      failed: () => throwError(() => new Error('offline')),
      loading: () => NEVER,
    };

    for (const [name, get] of Object.entries(unloaded)) {
      it(`cannot save, publish, or create a record while the edit page is ${name}`, async () => {
        const save = vi.fn((product: Product) => of(product));
        const fixture = await render('edit', 'info-system', { get, save });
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

    it('does not add a product to the list when an unknown id is saved', async () => {
      const fixture = await render('edit', 'does-not-exist');
      const root: HTMLElement = fixture.nativeElement;
      const api = TestBed.inject(ProductsService);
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
      const save = vi.fn((product: Product) => of(product));
      const fixture = await render('edit', 'info-system', {
        get: () =>
          failed
            ? throwError(() => new Error('failed'))
            : of(named('info-system', 'بعد إعادة المحاولة')),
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
      expect(save.mock.calls[0]?.[0]).toMatchObject({ id: 'info-system', published: false });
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
      URL.createObjectURL = () => `blob:product/${(created += 1)}`;
      URL.revokeObjectURL = revoke;
    });

    afterEach(() => {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    });

    it('keeps a picked image previewable after leaving and returning to its step', async () => {
      const fixture = await render('edit', 'info-system');
      const root: HTMLElement = fixture.nativeElement;
      const editor = fixture.componentInstance;

      pickFile(root, '.editor-section--cover input[type="file"]', 'cover.png');
      await settle(fixture);
      const url = editor.draft().cover.ar.imageUrl;
      expect(url).toBe('blob:product/1');

      editor.select(1);
      await settle(fixture);
      expect(root.querySelector('app-info-step')).toBeNull();
      editor.select(0);
      await settle(fixture);

      expect(revoke).not.toHaveBeenCalled();
      expect(editor.draft().cover.ar.imageUrl).toBe(url);
      expect(
        root.querySelector('.editor-section--cover img.uploader__preview')?.getAttribute('src'),
      ).toBe(url);
    });

    it('revokes only the replaced image, including after the step was left and re-entered', async () => {
      const fixture = await render('edit', 'info-system');
      const root: HTMLElement = fixture.nativeElement;
      const editor = fixture.componentInstance;

      pickFile(root, '.editor-section--cover input[type="file"]', 'first.png');
      await settle(fixture);
      editor.select(1);
      await settle(fixture);
      editor.select(0);
      await settle(fixture);
      pickFile(root, '.editor-section--cover input[type="file"]', 'second.png');
      await settle(fixture);

      expect(revoke).toHaveBeenCalledTimes(1);
      expect(revoke).toHaveBeenCalledWith('blob:product/1');
      expect(editor.draft().cover.ar.imageUrl).toBe('blob:product/2');
    });

    it('revokes a newly selected unsaved image when the editor is closed', async () => {
      const fixture = await render('edit', 'info-system');
      const editor = fixture.componentInstance;

      pickFile(fixture.nativeElement, '.editor-section--cover input[type="file"]', 'cover.png');
      await settle(fixture);
      const url = editor.draft().cover.ar.imageUrl;

      fixture.destroy();
      expect(revoke).toHaveBeenCalledTimes(1);
      expect(revoke).toHaveBeenCalledWith(url);
    });

    it('keeps a saved cover after closing an editor that did not change it', async () => {
      const fixture = await render('edit', 'info-system');
      const root: HTMLElement = fixture.nativeElement;
      const api = TestBed.inject(ProductsService);

      pickFile(root, '.editor-section--cover input[type="file"]', 'saved.png');
      await settle(fixture);
      clickButton(root, 'حفظ كمسودة');
      await settle(fixture);
      const saved = (await firstValueFrom(api.get('info-system')))?.cover.ar.imageUrl;

      fixture.destroy();
      expect(revoke).not.toHaveBeenCalled();
      expect((await firstValueFrom(api.get('info-system')))?.cover.ar.imageUrl).toBe(saved);
    });

    it('does not break a saved cover when an unsaved edit replaces it, then closes', async () => {
      const fixture = await render('edit', 'info-system');
      const root: HTMLElement = fixture.nativeElement;
      const editor = fixture.componentInstance;
      const api = TestBed.inject(ProductsService);

      pickFile(root, '.editor-section--cover input[type="file"]', 'saved.png');
      await settle(fixture);
      clickButton(root, 'حفظ كمسودة');
      await settle(fixture);
      const saved = editor.draft().cover.ar.imageUrl;
      expect((await firstValueFrom(api.get('info-system')))?.cover.ar.imageUrl).toBe(saved);

      pickFile(root, '.editor-section--cover input[type="file"]', 'unsaved.png');
      await settle(fixture);
      expect(revoke).not.toHaveBeenCalled();
      expect(editor.draft().cover.ar.imageUrl).toBe('blob:product/2');

      fixture.destroy();
      expect(revoke).toHaveBeenCalledTimes(1);
      expect(revoke).toHaveBeenCalledWith('blob:product/2');
      expect((await firstValueFrom(api.get('info-system')))?.cover.ar.imageUrl).toBe(saved);
    });

    it('revokes the previous cover once a later save no longer uses it, and keeps the new one after close', async () => {
      const fixture = await render('edit', 'info-system');
      const root: HTMLElement = fixture.nativeElement;
      const editor = fixture.componentInstance;
      const api = TestBed.inject(ProductsService);

      pickFile(root, '.editor-section--cover input[type="file"]', 'first.png');
      await settle(fixture);
      clickButton(root, 'حفظ كمسودة');
      await settle(fixture);
      const first = editor.draft().cover.ar.imageUrl;

      pickFile(root, '.editor-section--cover input[type="file"]', 'second.png');
      await settle(fixture);
      expect(revoke).not.toHaveBeenCalled();
      clickButton(root, 'حفظ كمسودة');
      await settle(fixture);

      expect(revoke).toHaveBeenCalledTimes(1);
      expect(revoke).toHaveBeenCalledWith(first);
      expect((await firstValueFrom(api.get('info-system')))?.cover.ar.imageUrl).toBe(
        'blob:product/2',
      );

      fixture.destroy();
      expect(revoke).toHaveBeenCalledTimes(1);
      expect((await firstValueFrom(api.get('info-system')))?.cover.ar.imageUrl).toBe(
        'blob:product/2',
      );
    });
  });

  it('shows a permanent slug hint and an inline error for invalid non-empty slugs without transforming input', async () => {
    const fixture = await render('edit', 'info-system');
    const root: HTMLElement = fixture.nativeElement;
    const editor = fixture.componentInstance;

    editor.select(7);
    fixture.detectChanges();

    const hint = 'استخدم أحرفًا إنجليزية صغيرة وأرقامًا وشرطات فقط (مثال: my-product).';
    const error = 'الرابط المختصر يقبل الأحرف الإنجليزية الصغيرة والأرقام والشرطات فقط.';
    expect(root.textContent).toContain(hint);
    expect(editor.slugInvalid()).toBe(false);
    expect(root.textContent).not.toContain(error);

    editor.setSeo('slug', inputEvent('ITSM'));
    fixture.detectChanges();
    expect(editor.draft().seo.slug.ar).toBe('ITSM');
    expect(editor.slugInvalid()).toBe(true);
    expect(root.textContent).toContain(hint);
    expect(root.textContent).toContain(error);

    editor.setSeo('slug', inputEvent('my-product'));
    fixture.detectChanges();
    expect(editor.draft().seo.slug.ar).toBe('my-product');
    expect(editor.slugInvalid()).toBe(false);
    expect(root.textContent).toContain(hint);
    expect(root.textContent).not.toContain(error);

    editor.setSeo('slug', inputEvent(''));
    fixture.detectChanges();
    expect(editor.slugInvalid()).toBe(false);
    expect(root.textContent).not.toContain(error);
  });

  it('counts the active-locale summary and shows an inline error over 300 characters without truncating', async () => {
    const fixture = await render('edit', 'info-system');
    const root: HTMLElement = fixture.nativeElement;
    const editor = fixture.componentInstance;
    const summaryError = 'الحد الأقصى للوصف المختصر 300 حرف.';

    editor.setField('summary', inputEvent('a'.repeat(300)));
    fixture.detectChanges();
    expect(editor.draft().summary.ar).toHaveLength(300);
    expect(editor.summaryInvalid()).toBe(false);
    expect(root.textContent).toContain('300/300');
    expect(root.textContent).not.toContain(summaryError);

    editor.setField('summary', inputEvent('a'.repeat(301)));
    fixture.detectChanges();
    expect(editor.draft().summary.ar).toHaveLength(301);
    expect(editor.summaryInvalid()).toBe(true);
    expect(root.textContent).toContain('301/300');
    expect(root.textContent).toContain(summaryError);
  });

  it('blocks save when the inactive summary locale exceeds 300 characters', async () => {
    const fixture = await render('edit', 'info-system');
    const root: HTMLElement = fixture.nativeElement;
    const editor = fixture.componentInstance;
    const api = TestBed.inject(ProductsService);
    const save = vi.spyOn(api, 'save');

    editor.draft.update((current) => ({
      ...current,
      summary: localeText('قصير', 'e'.repeat(301)),
    }));
    fixture.detectChanges();
    expect(editor.summaryInvalid()).toBe(false);

    clickButton(root, 'حفظ كمسودة');
    await settle(fixture);

    expect(save).not.toHaveBeenCalled();
    expect(editor.locale()).toBe('en');
    expect(editor.step()).toBe(0);
    expect(editor.summaryInvalid()).toBe(true);
    expect(root.textContent).toContain('Short Description Must Not Exceed 300 Characters.');
  });

  it('maps 422 field errors to nested UI fields, navigates to the step, and clears them on edit', async () => {
    const fixture = await render('edit', 'info-system');
    const root: HTMLElement = fixture.nativeElement;
    const editor = fixture.componentInstance;
    const api = TestBed.inject(ProductsService);
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate');
    const messages = TestBed.inject(MessageService);
    const add = vi.spyOn(messages, 'add');
    const nameBefore = editor.draft().name.ar;
    vi.spyOn(api, 'save').mockReturnValue(
      throwError(
        () =>
          new ApiError(422, 'The given data was invalid.', {
            slug: ['The slug format is invalid.'],
            'meta_keywords.ar.0': ['May not be greater than 50 characters.'],
            'sectors.0.image.ar': ['The sectors.0.image.ar field is required.'],
          }),
      ),
    );

    clickButton(root, 'حفظ كمسودة');
    await settle(fixture);

    expect(navigate).not.toHaveBeenCalled();
    expect(editor.draft().name.ar).toBe(nameBefore);
    expect(editor.step()).toBe(7);
    expect(editor.slugErrorText()).toBe('The slug format is invalid.');
    expect(editor.keywordsErrorText()).toBe('May not be greater than 50 characters.');
    expect(add).not.toHaveBeenCalled();

    editor.setSeo('slug', inputEvent('itsm'));
    fixture.detectChanges();
    expect(editor.slugErrorText()).toBe('');
    expect(editor.serverErrors()['slug']).toBeUndefined();

    editor.setSeo('keywords', inputEvent('قصير'));
    fixture.detectChanges();
    expect(editor.keywordsErrorText()).toBe('');

    editor.serverErrors.set({
      'sectors.0.image.ar': ['The sectors.0.image.ar field is required.'],
    });
    editor.select(1);
    fixture.detectChanges();
    expect(editor.step()).toBe(1);
    expect(editor.sectorImageError(0)).toBe('The sectors.0.image.ar field is required.');
    editor.setSectorImage(0, { name: 'b.png', url: 'blob:sector/1' }, 'ar');
    fixture.detectChanges();
    expect(editor.serverErrors()['sectors.0.image.ar']).toBeUndefined();
  });

  it('shows a message and keeps the entered values when an image upload is rejected with 422', async () => {
    const fixture = await render('edit', 'info-system');
    const root: HTMLElement = fixture.nativeElement;
    const editor = fixture.componentInstance;
    const api = TestBed.inject(ProductsService);
    const add = vi.spyOn(TestBed.inject(MessageService), 'add');
    const nameBefore = editor.draft().name.ar;
    const stepBefore = editor.step();
    vi.spyOn(api, 'save').mockReturnValue(
      throwError(
        () =>
          new ApiError(422, 'The file field must be a file of type: png, jpg, jpeg.', {
            file: ['The file field must be a file of type: png, jpg, jpeg.'],
          }),
      ),
    );

    clickButton(root, 'حفظ كمسودة');
    await settle(fixture);

    expect(add).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: 'error',
        summary: 'The file field must be a file of type: png, jpg, jpeg.',
      }),
    );
    expect(editor.draft().name.ar).toBe(nameBefore);
    expect(editor.step()).toBe(stepBefore);
  });

  it('blocks leaving the SEO step and publishing when slug or keywords are invalid', async () => {
    const fixture = await render('edit', 'info-system');
    const root: HTMLElement = fixture.nativeElement;
    const editor = fixture.componentInstance;
    const api = TestBed.inject(ProductsService);
    const save = vi.spyOn(api, 'save');

    editor.select(7);
    fixture.detectChanges();
    editor.setSeo('slug', inputEvent('ITSM'));
    fixture.detectChanges();
    expect(editor.slugInvalid()).toBe(true);

    editor.select(0);
    fixture.detectChanges();
    expect(editor.step()).toBe(7);
    expect(editor.locale()).toBe('ar');

    clickButton(root, 'حفظ كمسودة');
    await settle(fixture);
    expect(save).not.toHaveBeenCalled();
    expect(editor.step()).toBe(7);

    editor.setSeo('slug', inputEvent('itsm'));
    editor.draft.update((current) => ({
      ...current,
      seo: {
        ...current.seo,
        keywords: localeText('قصير', 'e'.repeat(51)),
      },
    }));
    fixture.detectChanges();
    expect(editor.slugInvalid()).toBe(false);

    editor.select(6);
    fixture.detectChanges();
    expect(editor.step()).toBe(7);
    expect(editor.locale()).toBe('en');
    expect(editor.keywordsInvalid()).toBe(true);

    editor.setSeo('keywords', inputEvent('ok, short'));
    fixture.detectChanges();
    editor.select(6);
    fixture.detectChanges();
    expect(editor.step()).toBe(6);
  });

  it('counts the longest active-locale keyword and blocks save when any keyword exceeds 50 characters', async () => {
    const fixture = await render('edit', 'info-system');
    const root: HTMLElement = fixture.nativeElement;
    const editor = fixture.componentInstance;
    const api = TestBed.inject(ProductsService);
    const save = vi.spyOn(api, 'save');
    const tooLong = 'ك'.repeat(51);
    const error = 'كل كلمة مفتاحية يجب ألا تتجاوز 50 حرفًا.';

    editor.select(7);
    fixture.detectChanges();

    editor.setSeo('keywords', inputEvent(`قصير, ${'a'.repeat(50)}`));
    fixture.detectChanges();
    expect(editor.keywordsLongest()).toBe(50);
    expect(editor.keywordsInvalid()).toBe(false);
    expect(root.textContent).toContain('50/50');
    expect(root.textContent).not.toContain(error);

    editor.setSeo('keywords', inputEvent(`قصير, ${tooLong}`));
    fixture.detectChanges();
    expect(editor.draft().seo.keywords.ar).toContain(tooLong);
    expect(editor.keywordsLongest()).toBe(51);
    expect(editor.keywordsInvalid()).toBe(true);
    expect(root.textContent).toContain('51/50');
    expect(root.textContent).toContain(error);

    editor.draft.update((current) => ({
      ...current,
      seo: {
        ...current.seo,
        keywords: localeText('قصير', 'e'.repeat(51)),
      },
    }));
    fixture.detectChanges();
    expect(editor.keywordsInvalid()).toBe(false);

    clickButton(root, 'حفظ كمسودة');
    await settle(fixture);
    expect(save).not.toHaveBeenCalled();
    expect(editor.step()).toBe(7);
    expect(editor.locale()).toBe('en');
    expect(editor.keywordsInvalid()).toBe(true);
    expect(root.textContent).toContain('Each Keyword Must Not Exceed 50 Characters.');
  });

  it('blocks navigation and save for incomplete workflow steps without discarding partial input', async () => {
    const fixture = await render('edit', 'info-system');
    const root: HTMLElement = fixture.nativeElement;
    const editor = fixture.componentInstance;
    const api = TestBed.inject(ProductsService);
    const save = vi.spyOn(api, 'save');

    editor.select(5);
    fixture.detectChanges();
    editor.draft.update((current) => ({
      ...current,
      steps: [
        {
          id: 'step-1',
          title: localeText('', 'English only'),
          body: localeText('', 'English body'),
          image: {
            ar: { imageName: '', imageUrl: '', imageUuid: null },
            en: { imageName: '', imageUrl: '', imageUuid: null },
          },
        },
      ],
    }));
    fixture.detectChanges();

    expect(editor.workflowStepTitleError(0)).toContain('عنوان الخطوة بالعربية مطلوب');
    expect(editor.workflowStepBodyError(0)).toContain('وصف الخطوة بالعربية مطلوب');
    expect(root.textContent).toContain('عنوان الخطوة بالعربية مطلوب');

    editor.select(6);
    fixture.detectChanges();
    expect(editor.step()).toBe(5);
    expect(editor.locale()).toBe('ar');
    expect(editor.draft().steps[0]?.title.en).toBe('English only');
    expect(editor.draft().steps[0]?.body.en).toBe('English body');

    clickButton(root, 'حفظ كمسودة');
    await settle(fixture);
    expect(save).not.toHaveBeenCalled();
    expect(editor.step()).toBe(5);

    editor.draft.update((current) => ({
      ...current,
      steps: [
        {
          ...current.steps[0]!,
          title: localeText('عنوان عربي', 'English only'),
          body: localeText('وصف عربي', 'English body'),
        },
      ],
    }));
    fixture.detectChanges();
    expect(editor.workflowStepTitleError(0)).toBe('');
    expect(editor.workflowStepBodyError(0)).toBe('');

    editor.select(6);
    fixture.detectChanges();
    expect(editor.step()).toBe(6);
  });

  it('blocks save for English-only sector images and accepts Arabic images without re-upload', async () => {
    const fixture = await render('edit', 'info-system');
    const root: HTMLElement = fixture.nativeElement;
    const editor = fixture.componentInstance;
    const api = TestBed.inject(ProductsService);
    const save = vi.spyOn(api, 'save');
    const sectorError = 'صورة القطاع بالعربية مطلوبة.';

    editor.select(1);
    fixture.detectChanges();

    editor.draft.update((current) => ({
      ...current,
      sectors: [
        {
          id: '31',
          image: {
            ar: { imageName: '', imageUrl: '', imageUuid: null },
            en: {
              imageName: 'en.png',
              imageUrl: 'https://cdn.test/en.png',
              imageUuid: 'sec-en',
            },
          },
        },
      ],
    }));
    fixture.detectChanges();
    expect(editor.sectorArabicImageInvalid(0)).toBe(true);
    expect(root.textContent).toContain(sectorError);

    clickButton(root, 'حفظ كمسودة');
    await settle(fixture);
    expect(save).not.toHaveBeenCalled();
    expect(editor.step()).toBe(1);
    expect(editor.locale()).toBe('ar');

    editor.draft.update((current) => ({
      ...current,
      sectors: [
        {
          id: '31',
          image: {
            ar: {
              imageName: 'ar.png',
              imageUrl: 'https://cdn.test/ar.png',
              imageUuid: 'sec-ar',
            },
            en: {
              imageName: 'en.png',
              imageUrl: 'https://cdn.test/en.png',
              imageUuid: 'sec-en',
            },
          },
        },
      ],
    }));
    fixture.detectChanges();
    expect(editor.sectorArabicImageInvalid(0)).toBe(false);
    expect(root.textContent).not.toContain(sectorError);

    clickButton(root, 'حفظ كمسودة');
    await settle(fixture);
    expect(save).toHaveBeenCalled();
  });

  it('blocks save for incomplete new repeater rows and allows existing server rows', async () => {
    const fixture = await render('create');
    const root: HTMLElement = fixture.nativeElement;
    const editor = fixture.componentInstance;
    const api = TestBed.inject(ProductsService);
    const save = vi.spyOn(api, 'save');

    enterName(root, 'منتج جديد');
    fixture.detectChanges();
    [...root.querySelectorAll<HTMLButtonElement>('.locale-switch__option')]
      .find((button) => button.textContent?.includes('English'))
      ?.click();
    fixture.detectChanges();
    enterName(root, 'New product');
    fixture.detectChanges();
    [...root.querySelectorAll<HTMLButtonElement>('.locale-switch__option')]
      .find(
        (button) => button.textContent?.includes('عربي') || button.textContent?.includes('Arabic'),
      )
      ?.click();
    fixture.detectChanges();

    editor.draft.update((current) => ({
      ...current,
      features: [
        {
          id: 'point-new',
          title: localeText('', 'Only English'),
          body: localeText('وصف', 'Body'),
          image: {
            ar: { imageName: '', imageUrl: '', imageUuid: null },
            en: { imageName: '', imageUrl: '', imageUuid: null },
          },
        },
      ],
    }));
    fixture.detectChanges();
    expect(editor.featureTitleError(0)).toBe(editor.copy('product.required'));
    expect(editor.featureBodyError(0)).toBe('');

    clickButton(root, 'حفظ كمسودة');
    await settle(fixture);
    expect(save).not.toHaveBeenCalled();
    expect(editor.step()).toBe(0);
    expect(editor.locale()).toBe('ar');

    editor.draft.update((current) => ({
      ...current,
      features: [
        {
          id: '12',
          title: localeText('', 'Server EN only'),
          body: localeText('', 'Server EN only'),
          image: {
            ar: { imageName: '', imageUrl: '', imageUuid: null },
            en: { imageName: '', imageUrl: '', imageUuid: null },
          },
        },
      ],
      integrations: [
        {
          id: 'media-new',
          title: localeText('تكامل', 'Integration'),
          body: localeText('', ''),
          image: {
            ar: { imageName: '', imageUrl: '', imageUuid: null },
            en: { imageName: '', imageUrl: '', imageUuid: null },
          },
        },
      ],
    }));
    fixture.detectChanges();
    expect(editor.featureTitleError(0)).toBe('');
    expect(editor.integrationImageError(0)).toBe(editor.copy('product.imageRequired'));

    clickButton(root, 'حفظ كمسودة');
    await settle(fixture);
    expect(save).not.toHaveBeenCalled();
    expect(editor.step()).toBe(3);

    editor.draft.update((current) => ({
      ...current,
      integrations: [
        {
          id: 'media-new',
          title: localeText('تكامل', 'Integration'),
          body: localeText('', ''),
          image: {
            ar: {
              imageName: 'a.png',
              imageUrl: 'https://cdn.test/a.png',
              imageUuid: 'img-1',
            },
            en: { imageName: '', imageUrl: '', imageUuid: null },
          },
        },
      ],
    }));
    fixture.detectChanges();
    expect(editor.integrationImageError(0)).toBe('');

    clickButton(root, 'حفظ كمسودة');
    await settle(fixture);
    expect(save).toHaveBeenCalled();
    const payload = save.mock.calls[0]?.[0] as Product;
    expect(payload.features[0]?.id).toBe('12');
    expect(payload.integrations[0]?.image.ar.imageUuid).toBe('img-1');
  });

  describe('unsaved changes', () => {
    const ask = () => vi.mocked(ConfirmDialog.prototype.ask);

    function beforeUnload(): Event {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event;
    }

    beforeEach(() => ask().mockClear());

    describe('dirty', () => {
      it('is false for a fresh create form', async () => {
        const fixture = await render('create');

        expect(fixture.componentInstance.status()).toBe('ready');
        expect(fixture.componentInstance.dirty()).toBe(false);
      });

      it('is false for a product loaded in edit mode', async () => {
        const fixture = await render('edit', 'info-system');

        expect(fixture.componentInstance.status()).toBe('ready');
        expect(fixture.componentInstance.draft().id).toBe('info-system');
        expect(fixture.componentInstance.dirty()).toBe(false);
      });

      it('stays false while moving through all eight steps', async () => {
        const fixture = await render('edit', 'info-system');
        const editor = fixture.componentInstance;
        expect(PRODUCT_STEPS).toHaveLength(8);

        for (let index = 0; index < PRODUCT_STEPS.length; index += 1) {
          editor.select(index);
          await settle(fixture);
          expect(editor.step()).toBe(index);
          expect(editor.dirty()).toBe(false);
        }
        for (let index = PRODUCT_STEPS.length - 1; index > 0; index -= 1) {
          editor.previous();
          await settle(fixture);
          expect(editor.dirty()).toBe(false);
        }
        editor.next();
        await settle(fixture);
        expect(editor.step()).toBe(1);
        expect(editor.dirty()).toBe(false);
      });

      it('stays false after switching the content language', async () => {
        const fixture = await render('edit', 'info-system');
        const root: HTMLElement = fixture.nativeElement;
        const editor = fixture.componentInstance;

        switchToEnglish(root);
        await settle(fixture);
        expect(editor.locale()).toBe('en');
        expect(editor.dirty()).toBe(false);

        editor.useLocale('ar');
        await settle(fixture);
        expect(editor.locale()).toBe('ar');
        expect(editor.dirty()).toBe(false);
      });

      it('becomes true after a real edit in edit mode', async () => {
        const fixture = await render('edit', 'info-system');
        enterName(fixture.nativeElement, 'اسم معدل');
        fixture.detectChanges();

        expect(fixture.componentInstance.dirty()).toBe(true);
      });

      it('becomes true after a real edit in create mode', async () => {
        const fixture = await render('create');
        enterName(fixture.nativeElement, 'منتج جديد');
        fixture.detectChanges();

        expect(fixture.componentInstance.dirty()).toBe(true);
      });

      it('is false again after a successful save that stays on the page', async () => {
        const fixture = await render('edit', 'info-system');
        const root: HTMLElement = fixture.nativeElement;
        const editor = fixture.componentInstance;
        const router = TestBed.inject(Router);

        enterName(root, 'اسم معدل');
        fixture.detectChanges();
        expect(editor.dirty()).toBe(true);

        clickButton(root, 'حفظ كمسودة');
        await settle(fixture);

        expect(router.url).toBe('/');
        expect(editor.draft().name.ar).toBe('اسم معدل');
        expect(editor.dirty()).toBe(false);
      });

      it('stays true when the save fails', async () => {
        const save = vi.fn(() => throwError(() => new Error('offline')));
        const fixture = await render('edit', 'info-system', {
          get: () => of(named('info-system', 'منتج')),
          save,
        });
        const root: HTMLElement = fixture.nativeElement;
        const editor = fixture.componentInstance;

        enterName(root, 'اسم معدل');
        fixture.detectChanges();
        clickButton(root, 'حفظ كمسودة');
        await settle(fixture);

        expect(save).toHaveBeenCalledTimes(1);
        expect(editor.saving()).toBe(false);
        expect(editor.dirty()).toBe(true);
        expect(editor.draft().name.ar).toBe('اسم معدل');
      });
    });

    describe('canLeave', () => {
      it('allows leaving without asking when nothing changed', async () => {
        const fixture = await render('edit', 'info-system');

        expect(await fixture.componentInstance.canLeave()).toBe(true);
        expect(ask()).not.toHaveBeenCalled();
      });

      it('asks when there are unsaved changes and follows the answer', async () => {
        const fixture = await render('edit', 'info-system');
        const editor = fixture.componentInstance;
        enterName(fixture.nativeElement, 'اسم معدل');
        fixture.detectChanges();

        ask().mockResolvedValueOnce(true);
        expect(await editor.canLeave()).toBe(true);
        ask().mockResolvedValueOnce(false);
        expect(await editor.canLeave()).toBe(false);

        expect(ask()).toHaveBeenCalledTimes(2);
        expect(ask()).toHaveBeenCalledWith(
          expect.objectContaining({
            title: 'مغادرة بدون حفظ؟',
            confirmLabel: 'مغادرة',
            danger: true,
          }),
        );
        expect(editor.dirty()).toBe(true);
      });

      it('does not ask once the editor is leaving after a save', async () => {
        const fixture = await render('edit', 'info-system');
        const root: HTMLElement = fixture.nativeElement;
        const editor = fixture.componentInstance;
        const router = TestBed.inject(Router);

        clickButton(root, 'حفظ التعديلات');
        await settle(fixture);
        expect(router.url).toBe('/products');
        enterName(root, 'تعديل بعد الحفظ');
        fixture.detectChanges();
        expect(editor.dirty()).toBe(true);

        expect(await editor.canLeave()).toBe(true);
        expect(ask()).not.toHaveBeenCalled();
      });

      it('does not ask a second time after the delete confirmation', async () => {
        const fixture = await render('edit', 'info-system');
        const editor = fixture.componentInstance;
        const router = TestBed.inject(Router);
        enterName(fixture.nativeElement, 'اسم معدل');
        fixture.detectChanges();

        await editor.remove();
        await settle(fixture);

        expect(router.url).toBe('/products');
        expect(ask()).toHaveBeenCalledTimes(1);
        expect(ask()).toHaveBeenCalledWith(expect.objectContaining({ title: 'حذف المنتج' }));
        expect(await editor.canLeave()).toBe(true);
        expect(ask()).toHaveBeenCalledTimes(1);
      });

      it('leaves the question to the guard when the back button leaves the first create step', async () => {
        const fixture = await render('create');
        const editor = fixture.componentInstance;
        const router = TestBed.inject(Router);
        enterName(fixture.nativeElement, 'منتج جديد');
        fixture.detectChanges();

        editor.previous();
        await settle(fixture);

        expect(router.url).toBe('/products');
        expect(ask()).not.toHaveBeenCalled();
        expect(await editor.canLeave()).toBe(true);
        expect(ask()).toHaveBeenCalledTimes(1);
      });
    });

    describe('beforeunload', () => {
      it('does not block when nothing changed', async () => {
        await render('edit', 'info-system');

        expect(beforeUnload().defaultPrevented).toBe(false);
      });

      it('blocks when there are unsaved changes', async () => {
        const fixture = await render('edit', 'info-system');
        enterName(fixture.nativeElement, 'اسم معدل');
        fixture.detectChanges();

        expect(beforeUnload().defaultPrevented).toBe(true);
      });

      it('does not block once the editor is leaving', async () => {
        const fixture = await render('edit', 'info-system');
        const root: HTMLElement = fixture.nativeElement;

        clickButton(root, 'حفظ التعديلات');
        await settle(fixture);
        enterName(root, 'تعديل بعد الحفظ');
        fixture.detectChanges();
        expect(fixture.componentInstance.dirty()).toBe(true);

        expect(beforeUnload().defaultPrevented).toBe(false);
      });
    });

    describe('when the navigation after leaving does not happen', () => {
      it('guards again after a save whose navigation was cancelled', async () => {
        const fixture = await render('edit', 'info-system');
        const root: HTMLElement = fixture.nativeElement;
        const editor = fixture.componentInstance;
        const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(false);

        clickButton(root, 'حفظ التعديلات');
        await settle(fixture);
        expect(navigate).toHaveBeenCalledWith(['/products']);

        enterName(root, 'تعديل بعد الحفظ');
        fixture.detectChanges();
        expect(beforeUnload().defaultPrevented).toBe(true);
        expect(await editor.canLeave()).toBe(true);
        expect(ask()).toHaveBeenCalledTimes(1);
      });

      it('guards again after a delete whose navigation was cancelled', async () => {
        const fixture = await render('edit', 'info-system');
        const editor = fixture.componentInstance;
        const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(false);

        await editor.remove();
        await settle(fixture);
        expect(navigate).toHaveBeenCalledWith(['/products']);
        ask().mockClear();

        enterName(fixture.nativeElement, 'تعديل بعد الحذف');
        fixture.detectChanges();
        expect(beforeUnload().defaultPrevented).toBe(true);
        expect(await editor.canLeave()).toBe(true);
        expect(ask()).toHaveBeenCalledTimes(1);
      });

      it('stays silent when the navigation succeeds', async () => {
        const fixture = await render('edit', 'info-system');
        const root: HTMLElement = fixture.nativeElement;
        const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

        clickButton(root, 'حفظ التعديلات');
        await settle(fixture);
        expect(navigate).toHaveBeenCalledTimes(1);
        enterName(root, 'تعديل بعد الحفظ');
        fixture.detectChanges();

        expect(beforeUnload().defaultPrevented).toBe(false);
        expect(await fixture.componentInstance.canLeave()).toBe(true);
        expect(ask()).not.toHaveBeenCalled();
      });
    });

    describe('undo', () => {
      const undoButton = (root: HTMLElement) => button(root, 'تراجع');

      function edit(editor: ProductEditor, name: string): void {
        editor.useLocale('ar');
        editor.setField('name', inputEvent(name));
      }

      it('is disabled and does nothing while nothing changed', async () => {
        const fixture = await render('edit', 'info-system');
        const root: HTMLElement = fixture.nativeElement;
        const editor = fixture.componentInstance;
        const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
        const before = editor.draft();

        expect(undoButton(root).disabled).toBe(true);
        undoButton(root).click();
        await editor.undo();
        await settle(fixture);

        expect(ask()).not.toHaveBeenCalled();
        expect(editor.draft()).toBe(before);
        expect(toast).not.toHaveBeenCalled();
      });

      it('enables the button once something changed', async () => {
        const fixture = await render('edit', 'info-system');
        const root: HTMLElement = fixture.nativeElement;

        edit(fixture.componentInstance, 'اسم معدل');
        fixture.detectChanges();

        expect(undoButton(root).disabled).toBe(false);
      });

      it('has no undo button and does nothing in create mode', async () => {
        const fixture = await render('create');
        const root: HTMLElement = fixture.nativeElement;
        const editor = fixture.componentInstance;
        enterName(root, 'منتج جديد');
        fixture.detectChanges();
        expect(editor.dirty()).toBe(true);
        const before = editor.draft();

        await editor.undo();

        expect(root.querySelector('.pi-undo')).toBeNull();
        expect(ask()).not.toHaveBeenCalled();
        expect(editor.draft()).toBe(before);
        expect(editor.dirty()).toBe(true);
      });

      it('asks with a danger dialog, keeps the edits when declined, and restores when accepted', async () => {
        const fixture = await render('edit', 'info-system');
        const root: HTMLElement = fixture.nativeElement;
        const editor = fixture.componentInstance;
        const loaded = structuredClone(editor.draft());
        edit(editor, 'اسم معدل');
        fixture.detectChanges();

        ask().mockResolvedValueOnce(false);
        undoButton(root).click();
        await settle(fixture);
        expect(ask()).toHaveBeenCalledTimes(1);
        expect(ask()).toHaveBeenCalledWith(
          expect.objectContaining({
            title: 'التراجع عن التعديلات؟',
            confirmLabel: 'تراجع',
            danger: true,
          }),
        );
        expect(editor.draft().name.ar).toBe('اسم معدل');
        expect(editor.dirty()).toBe(true);

        undoButton(root).click();
        await settle(fixture);

        expect(ask()).toHaveBeenCalledTimes(2);
        expect(editor.draft()).toEqual(loaded);
        expect(editor.dirty()).toBe(false);
        expect(editor.draft()).toBe(editor['pristine']());
        expect(editor.draft()).not.toBe(editor['baseline']());
        expect(undoButton(root).disabled).toBe(true);
      });

      it('restores the loaded product after edits across steps, lists, images, SEO and locales', async () => {
        const fixture = await render('edit', 'info-system');
        const root: HTMLElement = fixture.nativeElement;
        const editor = fixture.componentInstance;
        const loaded = structuredClone(editor.draft());

        edit(editor, 'اسم معدل');
        editor.useLocale('en');
        editor.setField('summary', inputEvent('Changed summary'));
        editor.addPoint('features');
        editor.removePoint('challenges', 0);
        editor.setCover('cover', { name: 'c.png', url: 'https://cdn.test/c.png' });
        editor.setMediaText('tools', 0, 'title', inputEvent('Changed tool'));
        editor.addUnit();
        editor.removeSector(0);
        editor.setFaq(0, 'question', inputEvent('Changed question'));
        editor.setSeo('slug', inputEvent('changed-slug'));
        editor.setSeo('title', inputEvent('Changed SEO'));
        fixture.detectChanges();
        expect(editor.draft()).not.toEqual(loaded);
        expect(editor.dirty()).toBe(true);

        undoButton(root).click();
        await settle(fixture);

        expect(editor.draft()).toEqual(loaded);
        expect(editor.dirty()).toBe(false);
        expect(root.querySelector<HTMLInputElement>('input:not([type="file"])')?.value).toBe(
          loaded.name.en,
        );
      });

      it('does not share references with the restored snapshot', async () => {
        const fixture = await render('edit', 'info-system');
        const editor = fixture.componentInstance;
        const loadedName = editor.draft().name.ar;

        edit(editor, 'أول');
        await editor.undo();
        edit(editor, 'ثاني');
        expect(editor.dirty()).toBe(true);
        await editor.undo();

        expect(editor.draft().name.ar).toBe(loadedName);
        expect(editor.dirty()).toBe(false);
      });

      it('keeps the current step and language', async () => {
        const fixture = await render('edit', 'info-system');
        const editor = fixture.componentInstance;

        editor.select(3);
        editor.useLocale('en');
        editor.setField('name', inputEvent('Changed name'));
        await editor.undo();

        expect(editor.step()).toBe(3);
        expect(editor.locale()).toBe('en');
        expect(editor.dirty()).toBe(false);
      });

      it('clears the name error and the server errors', async () => {
        const fixture = await render('edit', 'info-system');
        const editor = fixture.componentInstance;
        edit(editor, 'اسم معدل');
        editor.nameError.set(true);
        editor.serverErrors.set({ 'title.ar': ['خطأ من السيرفر'] });

        await editor.undo();

        expect(editor.nameError()).toBe(false);
        expect(editor.serverErrors()).toEqual({});
      });

      it('shows an info message once restored', async () => {
        const fixture = await render('edit', 'info-system');
        const editor = fixture.componentInstance;
        const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
        edit(editor, 'اسم معدل');

        await editor.undo();

        expect(toast).toHaveBeenCalledWith({
          severity: 'info',
          summary: 'تمت استعادة آخر نسخة محفوظة',
        });
      });

      it('restores the last saved version instead of the first load', async () => {
        const fixture = await render('edit', 'info-system');
        const root: HTMLElement = fixture.nativeElement;
        const editor = fixture.componentInstance;

        edit(editor, 'اسم محفوظ');
        clickButton(root, 'حفظ كمسودة');
        await settle(fixture);
        expect(editor.dirty()).toBe(false);
        edit(editor, 'اسم غير محفوظ');
        ask().mockClear();

        await editor.undo();

        expect(editor.draft().name.ar).toBe('اسم محفوظ');
        expect(editor.dirty()).toBe(false);
      });

      it('goes back to the loaded version when the save in between failed', async () => {
        const save = vi.fn(() => throwError(() => new Error('offline')));
        const fixture = await render('edit', 'info-system', {
          get: () => of(named('info-system', 'منتج محمّل')),
          save,
        });
        const root: HTMLElement = fixture.nativeElement;
        const editor = fixture.componentInstance;

        edit(editor, 'اسم فشل حفظه');
        clickButton(root, 'حفظ كمسودة');
        await settle(fixture);
        expect(save).toHaveBeenCalledTimes(1);
        edit(editor, 'اسم آخر');

        await editor.undo();

        expect(editor.draft().name.ar).toBe('منتج محمّل');
        expect(editor.dirty()).toBe(false);
      });

      it('does not ask while a save is running', async () => {
        const fixture = await render('edit', 'info-system');
        const editor = fixture.componentInstance;
        edit(editor, 'اسم معدل');
        editor.saving.set(true);

        await editor.undo();

        expect(ask()).not.toHaveBeenCalled();
        expect(editor.draft().name.ar).toBe('اسم معدل');
      });

      it('leaves nothing for the leave guard to ask about afterwards', async () => {
        const fixture = await render('edit', 'info-system');
        const editor = fixture.componentInstance;
        edit(editor, 'اسم معدل');
        await editor.undo();
        ask().mockClear();

        expect(await editor.canLeave()).toBe(true);
        expect(ask()).not.toHaveBeenCalled();
        expect(beforeUnload().defaultPrevented).toBe(false);
      });

      it('opens one dialog when called twice in a row, and the second call returns at once', async () => {
        const fixture = await render('edit', 'info-system');
        const editor = fixture.componentInstance;
        const loadedName = editor.draft().name.ar;
        edit(editor, 'اسم معدل');
        let answer: (value: boolean) => void = () => undefined;
        ask().mockReturnValueOnce(
          new Promise<boolean>((resolve) => {
            answer = resolve;
          }),
        );

        const first = editor.undo();
        let secondDone = false;
        const second = editor.undo().then(() => {
          secondDone = true;
        });
        await Promise.resolve();

        expect(ask()).toHaveBeenCalledTimes(1);
        expect(secondDone).toBe(true);
        expect(editor.draft().name.ar).toBe('اسم معدل');

        answer(true);
        await first;
        await second;
        expect(editor.draft().name.ar).toBe(loadedName);

        edit(editor, 'اسم جديد');
        await editor.undo();
        expect(ask()).toHaveBeenCalledTimes(2);
        expect(editor.draft().name.ar).toBe(loadedName);
      });

      describe('image previews', () => {
        const originalCreate = URL.createObjectURL;
        const originalRevoke = URL.revokeObjectURL;
        let created = 0;
        let revoke: ReturnType<typeof vi.fn<(url: string) => void>>;
        const COVER = '.editor-section--cover input[type="file"]';

        beforeEach(() => {
          created = 0;
          revoke = vi.fn<(url: string) => void>();
          URL.createObjectURL = () => `blob:product/${(created += 1)}`;
          URL.revokeObjectURL = revoke;
        });

        afterEach(() => {
          URL.createObjectURL = originalCreate;
          URL.revokeObjectURL = originalRevoke;
        });

        it('revokes a preview created after the baseline and restores the saved image', async () => {
          const fixture = await render('edit', 'info-system');
          const root: HTMLElement = fixture.nativeElement;
          const editor = fixture.componentInstance;
          const savedCover = editor.draft().cover.ar.imageUrl;

          pickFile(root, COVER, 'unsaved.png');
          await settle(fixture);
          expect(editor.draft().cover.ar.imageUrl).toBe('blob:product/1');
          expect(revoke).not.toHaveBeenCalled();

          undoButton(root).click();
          await settle(fixture);

          expect(revoke).toHaveBeenCalledTimes(1);
          expect(revoke).toHaveBeenCalledWith('blob:product/1');
          expect(editor.draft().cover.ar.imageUrl).toBe(savedCover);
          expect(
            root.querySelector('.editor-section--cover img.uploader__preview')?.getAttribute('src'),
          ).not.toBe('blob:product/1');
        });

        it('revokes only the newer preview and keeps the one the baseline holds', async () => {
          const fixture = await render('edit', 'info-system');
          const root: HTMLElement = fixture.nativeElement;
          const editor = fixture.componentInstance;

          pickFile(root, COVER, 'saved.png');
          await settle(fixture);
          clickButton(root, 'حفظ كمسودة');
          await settle(fixture);
          const saved = editor.draft().cover.ar.imageUrl;
          expect(saved).toBe('blob:product/1');
          expect(editor['baseline']()?.cover.ar.imageUrl).toBe(saved);

          pickFile(root, COVER, 'unsaved.png');
          await settle(fixture);
          expect(editor.draft().cover.ar.imageUrl).toBe('blob:product/2');
          expect(revoke).not.toHaveBeenCalled();
          ask().mockClear();

          undoButton(root).click();
          await settle(fixture);

          expect(revoke).toHaveBeenCalledTimes(1);
          expect(revoke).toHaveBeenCalledWith('blob:product/2');
          expect(revoke).not.toHaveBeenCalledWith(saved);
          expect(editor.draft().cover.ar.imageUrl).toBe(saved);
          expect(editor.dirty()).toBe(false);
          expect(
            root.querySelector('.editor-section--cover img.uploader__preview')?.getAttribute('src'),
          ).toBe(saved);

          fixture.destroy();
          expect(revoke).toHaveBeenCalledTimes(1);
        });

        it('keeps an image that is in both the baseline and the edited draft', async () => {
          const fixture = await render('edit', 'info-system');
          const root: HTMLElement = fixture.nativeElement;
          const editor = fixture.componentInstance;

          pickFile(root, COVER, 'saved.png');
          await settle(fixture);
          clickButton(root, 'حفظ كمسودة');
          await settle(fixture);
          const saved = editor.draft().cover.ar.imageUrl;
          edit(editor, 'اسم معدل');
          ask().mockClear();

          await editor.undo();

          expect(revoke).not.toHaveBeenCalled();
          expect(editor.draft().cover.ar.imageUrl).toBe(saved);
        });

        it('keeps a baseline image even when the service holds no reference to it', async () => {
          const loaded = named('info-system', 'منتج محفوظ');
          const api = {
            get: () => of(structuredClone(loaded)),
            save: (product: Product) => of(structuredClone(product)),
          };
          const fixture = await render('edit', 'info-system', api);
          const root: HTMLElement = fixture.nativeElement;
          const editor = fixture.componentInstance;

          pickFile(root, COVER, 'saved.png');
          await settle(fixture);
          clickButton(root, 'حفظ كمسودة');
          await settle(fixture);
          const saved = editor.draft().cover.ar.imageUrl;
          expect(saved).toBe('blob:product/1');
          expect(editor['baseline']()?.cover.ar.imageUrl).toBe(saved);
          edit(editor, 'اسم معدل');
          ask().mockClear();

          await editor.undo();

          expect(revoke).not.toHaveBeenCalled();
          expect(editor.draft().cover.ar.imageUrl).toBe(saved);
        });
      });
    });
  });

  describe('server errors are cleared when the field is edited', () => {
    interface Case {
      name: string;
      path: string;
      sibling: string;
      edit: (editor: ProductEditor) => void;
      message: (editor: ProductEditor) => string;
    }
    const text = (value: string) => inputEvent(value);
    const file = { name: 'a.png', url: 'blob:product/9' };

    const cases: Case[] = [
      {
        name: 'offer title',
        path: 'offerings.0.title.ar',
        sibling: 'offerings.1.title.ar',
        edit: (editor) => editor.setPoint('offer', 0, 'title', text('عنوان')),
        message: (editor) => editor.offerTitleError(0),
      },
      {
        name: 'offer body',
        path: 'offerings.0.short_description.ar',
        sibling: 'offerings.1.short_description.ar',
        edit: (editor) => editor.setPoint('offer', 0, 'body', text('وصف')),
        message: (editor) => editor.offerBodyError(0),
      },
      {
        name: 'result title',
        path: 'results.0.title.ar',
        sibling: 'results.1.title.ar',
        edit: (editor) => editor.setPoint('results', 0, 'title', text('عنوان')),
        message: (editor) => editor.resultTitleError(0),
      },
      {
        name: 'result body',
        path: 'results.0.short_description.ar',
        sibling: 'results.1.short_description.ar',
        edit: (editor) => editor.setPoint('results', 0, 'body', text('وصف')),
        message: (editor) => editor.resultBodyError(0),
      },
      {
        name: 'highlight title (reasons)',
        path: 'reasons.0.title.ar',
        sibling: 'reasons.1.title.ar',
        edit: (editor) => editor.setPoint('highlights', 0, 'title', text('عنوان')),
        message: (editor) => editor.highlightTitleError(0),
      },
      {
        name: 'tool title (advantages)',
        path: 'advantages.0.title.ar',
        sibling: 'advantages.1.title.ar',
        edit: (editor) => editor.setMediaText('tools', 0, 'title', text('عنوان')),
        message: (editor) => editor.toolTitleError(0),
      },
      {
        name: 'tool body (advantages)',
        path: 'advantages.0.short_description.ar',
        sibling: 'advantages.1.short_description.ar',
        edit: (editor) => editor.setMediaText('tools', 0, 'body', text('وصف')),
        message: (editor) => editor.toolBodyError(0),
      },
      {
        name: 'integration image (picked)',
        path: 'integrations.0.image',
        sibling: 'integrations.1.image',
        edit: (editor) => editor.setMediaImage('integrations', 0, file),
        message: (editor) => editor.integrationImageError(0),
      },
      {
        name: 'integration image (cleared)',
        path: 'integrations.0.image',
        sibling: 'integrations.1.image',
        edit: (editor) => editor.clearMediaImage('integrations', 0),
        message: (editor) => editor.integrationImageError(0),
      },
      {
        name: 'unit title (modules)',
        path: 'modules.0.title.ar',
        sibling: 'modules.1.title.ar',
        edit: (editor) => editor.setUnit(0, 'title', text('عنوان')),
        message: (editor) => editor.unitTitleError(0),
      },
      {
        name: 'identity title (identity_items)',
        path: 'identity_items.0.title.ar',
        sibling: 'identity_items.1.title.ar',
        edit: (editor) => editor.setMediaText('identity', 0, 'title', text('عنوان')),
        message: (editor) => editor.identityTitleError(0),
      },
      {
        name: 'faq question',
        path: 'faqs.0.question.ar',
        sibling: 'faqs.1.question.ar',
        edit: (editor) => editor.setFaq(0, 'question', text('سؤال')),
        message: (editor) => editor.faqQuestionError(0),
      },
      {
        name: 'faq answer',
        path: 'faqs.0.answer.ar',
        sibling: 'faqs.1.answer.ar',
        edit: (editor) => editor.setFaq(0, 'answer', text('جواب')),
        message: (editor) => editor.faqAnswerError(0),
      },
    ];

    it.each(cases)(
      'clears the $name error and keeps the other server errors',
      async ({ path, sibling, edit, message }) => {
        const fixture = await render('create');
        const editor = fixture.componentInstance;
        editor.useLocale('ar');
        editor.serverErrors.set({
          [path]: ['Server says no'],
          [sibling]: ['Sibling error'],
          'meta_title.ar': ['Other group'],
        });
        expect(message(editor)).toBe('Server says no');

        edit(editor);

        expect(editor.serverErrors()[path]).toBeUndefined();
        expect(message(editor)).toBe('');
        expect(editor.serverErrors()[sibling]).toEqual(['Sibling error']);
        expect(editor.serverErrors()['meta_title.ar']).toEqual(['Other group']);
      },
    );

    it('only clears the error of the language being edited', async () => {
      const fixture = await render('create');
      const editor = fixture.componentInstance;
      editor.useLocale('en');
      const paths = [
        'offerings.0.title',
        'reasons.0.title',
        'advantages.0.title',
        'identity_items.0.title',
        'modules.0.title',
        'faqs.0.question',
      ];
      editor.serverErrors.set(
        Object.fromEntries(
          paths.flatMap((path) => [
            [`${path}.ar`, ['ar']],
            [`${path}.en`, ['en']],
          ]),
        ),
      );

      editor.setPoint('offer', 0, 'title', text('Title'));
      editor.setPoint('highlights', 0, 'title', text('Title'));
      editor.setMediaText('tools', 0, 'title', text('Title'));
      editor.setMediaText('identity', 0, 'title', text('Title'));
      editor.setUnit(0, 'title', text('Title'));
      editor.setFaq(0, 'question', text('Question'));

      for (const path of paths) {
        expect(editor.serverErrors()[`${path}.en`]).toBeUndefined();
        expect(editor.serverErrors()[`${path}.ar`]).toEqual(['ar']);
      }
    });

    it('still clears the groups that already worked', async () => {
      const fixture = await render('create');
      const editor = fixture.componentInstance;
      editor.useLocale('ar');
      editor.serverErrors.set({
        'features.0.title.ar': ['a'],
        'challenges.0.short_description.ar': ['b'],
        'workflow_steps.0.title.ar': ['c'],
      });

      editor.setPoint('features', 0, 'title', text('عنوان'));
      editor.setPoint('challenges', 0, 'body', text('وصف'));
      editor.setPoint('steps', 0, 'title', text('خطوة'));

      expect(editor.serverErrors()).toEqual({});
    });
  });
});

function inputEvent(value: string): Event {
  const input = document.createElement('input');
  input.value = value;
  return { target: input } as unknown as Event;
}

function enterName(root: HTMLElement, value: string): void {
  const name = root.querySelector<HTMLInputElement>('input:not([type="file"])');
  if (!name) {
    throw new Error('Product name field is missing');
  }
  name.value = value;
  name.dispatchEvent(new Event('input'));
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

function named(id: string, arabic: string): Product {
  return { ...blankProduct(), id, published: true, name: localeText(arabic, arabic) };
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
