import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { Subject, throwError } from 'rxjs';

import { authSession } from '../../../../core/auth/auth-session.fixture';
import { AuthService } from '../../../../core/auth/auth.service';
import { API_LATENCY_MS } from '../../../../core/config/latency';
import { ApiError } from '../../../../core/http/api-error';
import { LanguageService } from '../../../../core/services/language.service';
import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { localeText } from '../../models/product.model';
import type {
  ProductsPageContent,
  ProductsPageFeature,
  ProductsPageSector,
} from '../../models/products-page.model';
import { ProductsPageMemoryService } from '../../testing/products.memory';
import { ProductsPageService } from '../../services/products-page.service';
import { ProductsPageManage } from './products-page';

const PRODUCT_GRANTS = [
  'products.view',
  'products.create',
  'products.update',
  'products.delete',
] as const;

type ManageHarness = ProductsPageManage & {
  openFeature(feature?: ProductsPageFeature): void;
  openSector(sector?: ProductsPageSector): void;
  saveEditor(): void;
  text(value: { ar: string; en: string }): string;
  removeFeature(feature: ProductsPageFeature): Promise<void>;
  removeSector(sector: ProductsPageSector): Promise<void>;
  toggleFeatures(enabled: boolean): void;
  toggleSectors(enabled: boolean): void;
  retry(): void;
};

describe('ProductsPageManage', () => {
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
    vi.restoreAllMocks();
  });

  async function render(setup?: (api: ProductsPageService) => void) {
    TestBed.configureTestingModule({
      imports: [ProductsPageManage],
      providers: [
        MessageService,
        { provide: API_LATENCY_MS, useValue: 0 },
        { provide: ProductsPageService, useClass: ProductsPageMemoryService },
      ],
    });
    TestBed.inject(AuthService).session.set(
      authSession({
        token: 't',
        email: 'admin@codetech.sa',
        name: 'Admin',
        profileLoaded: true,
        permissions: [...PRODUCT_GRANTS],
      }),
    );
    setup?.(TestBed.inject(ProductsPageService));
    const fixture = TestBed.createComponent(ProductsPageManage);
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  function page(fixture: Awaited<ReturnType<typeof render>>): ManageHarness {
    return fixture.componentInstance as unknown as ManageHarness;
  }

  function saveDisabled(component: ManageHarness): boolean {
    if (component.editorKind() === 'feature') {
      return !component.text(component.draftFeature().title).trim();
    }
    return !component.draftSector().image.ar.imageUrl;
  }

  async function settle(fixture: Awaited<ReturnType<typeof render>>) {
    await new Promise((resolve) => setTimeout(resolve, 20));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const failure = () => throwError(() => new Error('boom'));

  it('loads features and sectors panels', async () => {
    const fixture = await render();
    const root: HTMLElement = fixture.nativeElement;
    const component = page(fixture);

    expect(component.status()).toBe('ready');
    expect(component.content()?.features.length).toBeGreaterThan(0);
    expect(component.content()?.sectors.length).toBeGreaterThan(0);
    expect(root.querySelector('app-products-page-features')).not.toBeNull();
    expect(root.querySelector('app-products-page-sectors')).not.toBeNull();
  });

  it('opens and cancels the feature editor', async () => {
    const fixture = await render();
    const component = page(fixture);

    component.openFeature();
    fixture.detectChanges();
    expect(component.editorOpen()).toBe(true);
    expect(component.editorKind()).toBe('feature');
    expect(component.editorMode()).toBe('create');
    expect(document.body.querySelector('app-products-page-editor-form')).not.toBeNull();

    component.editorOpen.set(false);
    fixture.detectChanges();
    expect(component.editorOpen()).toBe(false);
  });

  it('opens and cancels the sector editor', async () => {
    const fixture = await render();
    const component = page(fixture);

    component.openSector();
    fixture.detectChanges();
    expect(component.editorOpen()).toBe(true);
    expect(component.editorKind()).toBe('sector');
    expect(component.editorMode()).toBe('create');

    component.editorOpen.set(false);
    fixture.detectChanges();
    expect(component.editorOpen()).toBe(false);
  });

  it('disables save for an empty feature title and for a sector without an Arabic image', async () => {
    const fixture = await render();
    const component = page(fixture);

    component.openFeature();
    fixture.detectChanges();
    expect(saveDisabled(component)).toBe(true);

    component.draftFeature.update((current) => ({
      ...current,
      title: localeText('ميزة جديدة', 'New feature'),
    }));
    fixture.detectChanges();
    expect(saveDisabled(component)).toBe(false);

    component.openSector();
    fixture.detectChanges();
    expect(saveDisabled(component)).toBe(true);

    component.draftSector.update((current) => ({
      ...current,
      image: {
        ...current.image,
        ar: { ...current.image.ar, imageUrl: '/images/product-cover-desk.jpg' },
      },
    }));
    fixture.detectChanges();
    expect(saveDisabled(component)).toBe(false);
  });

  it('uses the editor locale when deciding whether a feature title is present', async () => {
    const fixture = await render();
    const component = page(fixture);

    component.openFeature();
    component.draftFeature.update((current) => ({
      ...current,
      title: { ar: 'عنوان عربي', en: '' },
    }));
    component.locale.set('ar');
    fixture.detectChanges();
    expect(saveDisabled(component)).toBe(false);

    component.locale.set('en');
    fixture.detectChanges();
    expect(saveDisabled(component)).toBe(true);
  });

  it('saves a new feature into content and closes the editor', async () => {
    const fixture = await render();
    const component = page(fixture);
    const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
    const before = component.content()!.features.length;

    component.openFeature();
    component.draftFeature.update((current) => ({
      ...current,
      title: localeText('ميزة اختبار', 'Test feature'),
      body: localeText('وصف', 'Body'),
    }));
    component.saveEditor();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.editorOpen()).toBe(false);
    expect(component.saving()).toBe(false);
    expect(component.content()!.features).toHaveLength(before + 1);
    expect(component.content()!.features.some((item) => item.title.ar === 'ميزة اختبار')).toBe(
      true,
    );
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith({
      severity: 'success',
      summary: TestBed.inject(LanguageService).t('product.page.featureSaved'),
    });
  });

  it('shows each feature icon upload in its own language view and keeps both icons', async () => {
    const fixture = await render();
    const component = page(fixture);
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    let seq = 0;
    URL.createObjectURL = () => `blob:feature/${(seq += 1)}`;
    // eslint-disable-next-line @typescript-eslint/no-empty-function
    URL.revokeObjectURL = () => {};

    try {
      component.openFeature();
      fixture.detectChanges();

      const inputs = () => [
        ...document.body.querySelectorAll<HTMLInputElement>(
          'app-products-page-editor-form input[type="file"]',
        ),
      ];
      const pick = (filename: string) => {
        expect(inputs()).toHaveLength(1);
        const input = inputs()[0]!;
        const file = new File([new Uint8Array([1])], filename, { type: 'image/png' });
        Object.defineProperty(input, 'files', { value: [file], configurable: true });
        input.dispatchEvent(new Event('change'));
        fixture.detectChanges();
      };
      const previewName = () =>
        document.body.querySelector('app-products-page-editor-form .uploader-file__name')
          ?.textContent ?? '';

      component.locale.set('ar');
      fixture.detectChanges();
      expect(component.draftFeature().image.en.imageUrl).toBe('');
      pick('ar-feature.png');
      expect(component.draftFeature().image.ar.imageUrl).toBe('blob:feature/1');
      expect(component.draftFeature().image.en.imageUrl).toBe('');
      expect(previewName()).toContain('ar-feature.png');

      component.locale.set('en');
      fixture.detectChanges();
      expect(previewName()).toBe('');
      pick('en-feature.png');
      expect(component.draftFeature().image.en.imageUrl).toBe('blob:feature/2');
      expect(component.draftFeature().image.ar.imageUrl).toBe('blob:feature/1');
      expect(previewName()).toContain('en-feature.png');

      component.locale.set('ar');
      fixture.detectChanges();
      expect(previewName()).toContain('ar-feature.png');
      const clear = document.body.querySelector<HTMLButtonElement>(
        'app-products-page-editor-form .uploader__clear',
      );
      expect(clear).toBeTruthy();
      clear!.click();
      fixture.detectChanges();
      expect(component.draftFeature().image.ar.imageUrl).toBe('');
      expect(component.draftFeature().image.en.imageUrl).toBe('blob:feature/2');

      component.draftFeature.update((current) => ({
        ...current,
        title: localeText('ميزة منفصلة', 'Separate feature'),
      }));
      const saveSpy = vi.spyOn(TestBed.inject(ProductsPageService), 'saveFeature');
      component.saveEditor();
      await settle(fixture);

      const savedArg = saveSpy.mock.calls[0]?.[0];
      expect(savedArg?.image.ar.imageUrl).toBe('');
      expect(savedArg?.image.en.imageName).toBe('en-feature.png');
    } finally {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    }
  });

  it('opens an existing feature that only has an Arabic icon and keeps it when the details change', async () => {
    const fixture = await render();
    const component = page(fixture);
    const existing = component.content()!.features[0]!;
    const withArabicIcon = {
      ...existing,
      image: {
        ar: {
          imageName: 'arabic.png',
          imageUrl: 'https://example.test/arabic.png',
          imageUuid: 'media-ar',
        },
        en: { imageName: '', imageUrl: '', imageUuid: null },
      },
    };
    component.openFeature(withArabicIcon);
    fixture.detectChanges();
    expect(component.draftFeature().image.ar.imageUuid).toBe('media-ar');
    expect(component.draftFeature().image.en.imageUrl).toBe('');

    const saveSpy = vi.spyOn(TestBed.inject(ProductsPageService), 'saveFeature');
    component.draftFeature.update((current) => ({
      ...current,
      title: localeText('عنوان محدث', 'Updated title'),
    }));
    component.saveEditor();
    await settle(fixture);

    const savedArg = saveSpy.mock.calls[0]?.[0];
    expect(savedArg?.image.ar.imageUuid).toBe('media-ar');
    expect(savedArg?.image.en.imageUrl).toBe('');
  });

  it('saves a new sector into content and closes the editor', async () => {
    const fixture = await render();
    const component = page(fixture);
    const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
    const before = component.content()!.sectors.length;

    component.openSector();
    component.draftSector.update((current) => ({
      ...current,
      title: localeText('قطاع اختبار', 'Test sector'),
      image: {
        ...current.image,
        ar: { ...current.image.ar, imageUrl: '/images/product-cover-wood.jpg' },
      },
    }));
    component.saveEditor();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.editorOpen()).toBe(false);
    expect(component.saving()).toBe(false);
    expect(component.content()!.sectors).toHaveLength(before + 1);
    expect(component.content()!.sectors.some((item) => item.title.ar === 'قطاع اختبار')).toBe(true);
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith({
      severity: 'success',
      summary: TestBed.inject(LanguageService).t('product.page.sectorSaved'),
    });
  });

  describe('feature and sector save failures', () => {
    it('keeps the feature editor open and toasts the backend message when save fails', async () => {
      const fixture = await render();
      const component = page(fixture);
      const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
      const before = component.content()!.features.length;
      const message = 'Feature title already exists.';
      vi.spyOn(TestBed.inject(ProductsPageService), 'saveFeature').mockReturnValue(
        throwError(() => new ApiError(422, message)),
      );

      component.openFeature();
      component.draftFeature.update((current) => ({
        ...current,
        title: localeText('ميزة فاشلة', 'Failed feature'),
      }));
      component.saveEditor();
      await settle(fixture);

      expect(component.editorOpen()).toBe(true);
      expect(component.saving()).toBe(false);
      expect(component.content()!.features).toHaveLength(before);
      expect(toast).toHaveBeenCalledTimes(1);
      expect(toast).toHaveBeenCalledWith({ severity: 'error', summary: message });
    });

    it('toasts the localized fallback when feature save fails without a backend message', async () => {
      const fixture = await render();
      const component = page(fixture);
      const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
      vi.spyOn(TestBed.inject(ProductsPageService), 'saveFeature').mockReturnValue(failure());

      component.openFeature();
      component.draftFeature.update((current) => ({
        ...current,
        title: localeText('ميزة فاشلة', 'Failed feature'),
      }));
      component.saveEditor();
      await settle(fixture);

      expect(component.editorOpen()).toBe(true);
      expect(component.saving()).toBe(false);
      expect(toast).toHaveBeenCalledTimes(1);
      expect(toast).toHaveBeenCalledWith({
        severity: 'error',
        summary: TestBed.inject(LanguageService).t('common.error'),
      });
    });

    it('keeps the sector editor open and toasts the backend message when save fails', async () => {
      const fixture = await render();
      const component = page(fixture);
      const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
      const before = component.content()!.sectors.length;
      const message = 'Sector image is required.';
      vi.spyOn(TestBed.inject(ProductsPageService), 'saveSector').mockReturnValue(
        throwError(() => new ApiError(422, message)),
      );

      component.openSector();
      component.draftSector.update((current) => ({
        ...current,
        image: {
          ...current.image,
          ar: { ...current.image.ar, imageUrl: '/images/product-cover-wood.jpg' },
        },
      }));
      component.saveEditor();
      await settle(fixture);

      expect(component.editorOpen()).toBe(true);
      expect(component.saving()).toBe(false);
      expect(component.content()!.sectors).toHaveLength(before);
      expect(toast).toHaveBeenCalledTimes(1);
      expect(toast).toHaveBeenCalledWith({ severity: 'error', summary: message });
    });

    it('toasts the localized fallback when sector save fails without a backend message', async () => {
      const fixture = await render();
      const component = page(fixture);
      const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
      vi.spyOn(TestBed.inject(ProductsPageService), 'saveSector').mockReturnValue(failure());

      component.openSector();
      component.draftSector.update((current) => ({
        ...current,
        image: {
          ...current.image,
          ar: { ...current.image.ar, imageUrl: '/images/product-cover-wood.jpg' },
        },
      }));
      component.saveEditor();
      await settle(fixture);

      expect(component.editorOpen()).toBe(true);
      expect(component.saving()).toBe(false);
      expect(toast).toHaveBeenCalledTimes(1);
      expect(toast).toHaveBeenCalledWith({
        severity: 'error',
        summary: TestBed.inject(LanguageService).t('common.error'),
      });
    });
  });

  it('does not save a feature when the current locale title is blank', async () => {
    const fixture = await render();
    const component = page(fixture);
    const before = component.content()!.features.length;

    component.openFeature();
    component.locale.set('en');
    component.draftFeature.update((current) => ({
      ...current,
      title: { ar: 'فقط عربي', en: '   ' },
    }));
    component.saveEditor();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.editorOpen()).toBe(true);
    expect(component.content()!.features).toHaveLength(before);
  });

  it('deletes a feature after confirmation and keeps it when cancelled', async () => {
    const fixture = await render();
    const component = page(fixture);
    const target = component.content()!.features[0];
    const before = component.content()!.features.length;

    const ask = vi.spyOn(ConfirmDialog.prototype, 'ask').mockResolvedValueOnce(false);
    await component.removeFeature(target);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(component.content()!.features).toHaveLength(before);
    expect(component.content()!.features.some((item) => item.id === target.id)).toBe(true);

    ask.mockResolvedValueOnce(true);
    await component.removeFeature(target);
    await new Promise((resolve) => setTimeout(resolve, 20));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.content()!.features).toHaveLength(before - 1);
    expect(component.content()!.features.some((item) => item.id === target.id)).toBe(false);
  });

  it('deletes a sector after confirmation', async () => {
    const fixture = await render();
    const component = page(fixture);
    const target = component.content()!.sectors[0];
    const before = component.content()!.sectors.length;

    vi.spyOn(ConfirmDialog.prototype, 'ask').mockResolvedValue(true);
    await component.removeSector(target);
    await new Promise((resolve) => setTimeout(resolve, 20));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.content()!.sectors).toHaveLength(before - 1);
    expect(component.content()!.sectors.some((item) => item.id === target.id)).toBe(false);
  });

  describe('load failures', () => {
    it('shows an error state with a retry instead of a permanent spinner', async () => {
      const fixture = await render((api) => {
        vi.spyOn(api, 'get').mockReturnValue(failure());
      });
      const component = page(fixture);
      const root: HTMLElement = fixture.nativeElement;

      expect(component.status()).toBe('error');
      expect(component.content()).toBeNull();
      expect(root.querySelector('app-state-view p-progress-spinner')).toBeNull();
      expect(root.querySelector('app-state-view .pi-exclamation-circle')).not.toBeNull();
      expect(root.querySelector('app-state-view button')).not.toBeNull();
      expect(root.querySelector('app-products-page-features')).toBeNull();
      expect(root.querySelector('app-products-page-sectors')).toBeNull();
    });

    it('shows the offline state when the request never reached the server', async () => {
      const fixture = await render((api) => {
        vi.spyOn(api, 'get').mockReturnValue(
          throwError(() => new HttpErrorResponse({ status: 0, statusText: 'Unknown Error' })),
        );
      });

      expect(page(fixture).status()).toBe('offline');
      expect(fixture.nativeElement.querySelector('app-state-view button')).not.toBeNull();
    });

    it('reloads the page content when the retry button is pressed', async () => {
      const fixture = await render((api) => {
        vi.spyOn(api, 'get').mockReturnValueOnce(failure());
      });
      const component = page(fixture);
      const root: HTMLElement = fixture.nativeElement;
      expect(component.status()).toBe('error');

      root.querySelector<HTMLButtonElement>('app-state-view button')?.click();
      await settle(fixture);

      expect(component.status()).toBe('ready');
      expect(component.content()?.features.length).toBeGreaterThan(0);
      expect(root.querySelector('app-state-view')).toBeNull();
      expect(root.querySelector('app-products-page-features')).not.toBeNull();
    });

    it('ignores a stale failure that arrives after a newer load succeeded', async () => {
      const pending: Subject<ProductsPageContent>[] = [];
      const fixture = await render((api) => {
        vi.spyOn(api, 'get').mockImplementation(() => {
          const subject = new Subject<ProductsPageContent>();
          pending.push(subject);
          return subject;
        });
      });
      const component = page(fixture);
      expect(pending).toHaveLength(1);

      component.retry();
      expect(pending).toHaveLength(2);
      const fresh = TestBed.runInInjectionContext(() => new ProductsPageMemoryService());
      let content: ProductsPageContent | undefined;
      fresh.get().subscribe((value) => (content = value));
      await new Promise((resolve) => setTimeout(resolve, 5));
      pending[1].next(content!);
      pending[1].complete();
      pending[0].error(new Error('late'));
      fixture.detectChanges();

      expect(component.status()).toBe('ready');
      expect(component.content()).not.toBeNull();
    });
  });

  describe('delete failures', () => {
    it('keeps the feature and shows an error toast when the delete fails', async () => {
      const fixture = await render();
      const component = page(fixture);
      const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
      vi.spyOn(TestBed.inject(ProductsPageService), 'removeFeature').mockReturnValue(failure());
      vi.spyOn(ConfirmDialog.prototype, 'ask').mockResolvedValue(true);
      const target = component.content()!.features[0];
      const before = component.content()!.features.length;

      await component.removeFeature(target);
      await settle(fixture);

      expect(component.content()!.features).toHaveLength(before);
      expect(component.content()!.features.some((item) => item.id === target.id)).toBe(true);
      expect(toast).toHaveBeenCalledTimes(1);
      expect(toast).toHaveBeenCalledWith({
        severity: 'error',
        summary: TestBed.inject(LanguageService).t('common.error'),
      });
    });

    it('keeps the sector and shows an error toast when the delete fails', async () => {
      const fixture = await render();
      const component = page(fixture);
      const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
      vi.spyOn(TestBed.inject(ProductsPageService), 'removeSector').mockReturnValue(failure());
      vi.spyOn(ConfirmDialog.prototype, 'ask').mockResolvedValue(true);
      const target = component.content()!.sectors[0];
      const before = component.content()!.sectors.length;

      await component.removeSector(target);
      await settle(fixture);

      expect(component.content()!.sectors).toHaveLength(before);
      expect(component.content()!.sectors.some((item) => item.id === target.id)).toBe(true);
      expect(toast).toHaveBeenCalledTimes(1);
      expect(toast).toHaveBeenCalledWith({
        severity: 'error',
        summary: TestBed.inject(LanguageService).t('common.error'),
      });
    });

    it('shows the success toast, and no error toast, when the delete works', async () => {
      const fixture = await render();
      const component = page(fixture);
      const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
      vi.spyOn(ConfirmDialog.prototype, 'ask').mockResolvedValue(true);

      await component.removeFeature(component.content()!.features[0]);
      await settle(fixture);
      await component.removeSector(component.content()!.sectors[0]);
      await settle(fixture);

      expect(toast).toHaveBeenCalledTimes(2);
      expect(toast.mock.calls.every(([message]) => message.severity === 'success')).toBe(true);
    });
  });

  describe('section toggles', () => {
    it('rolls the features switch back and toasts the backend message when the request fails', async () => {
      const fixture = await render();
      const component = page(fixture);
      const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
      const request = new Subject<ProductsPageContent>();
      vi.spyOn(TestBed.inject(ProductsPageService), 'toggleFeatures').mockReturnValue(request);
      const before = component.content()!.featuresEnabled;
      const message = 'Features section is locked.';

      component.toggleFeatures(!before);
      expect(component.content()!.featuresEnabled).toBe(!before);
      request.error(new ApiError(422, message));
      await settle(fixture);

      expect(component.content()!.featuresEnabled).toBe(before);
      expect(toast).toHaveBeenCalledTimes(1);
      expect(toast).toHaveBeenCalledWith({ severity: 'error', summary: message });
    });

    it('rolls the sectors switch back and toasts the localized fallback when the request fails', async () => {
      const fixture = await render();
      const component = page(fixture);
      const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
      const request = new Subject<ProductsPageContent>();
      vi.spyOn(TestBed.inject(ProductsPageService), 'toggleSectors').mockReturnValue(request);
      const before = component.content()!.sectorsEnabled;

      component.toggleSectors(!before);
      expect(component.content()!.sectorsEnabled).toBe(!before);
      request.error(new Error('boom'));
      await settle(fixture);

      expect(component.content()!.sectorsEnabled).toBe(before);
      expect(toast).toHaveBeenCalledTimes(1);
      expect(toast).toHaveBeenCalledWith({
        severity: 'error',
        summary: TestBed.inject(LanguageService).t('common.error'),
      });
    });

    it('ignores a stale features toggle failure after a newer toggle', async () => {
      const fixture = await render();
      const component = page(fixture);
      const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
      const first = new Subject<ProductsPageContent>();
      const second = new Subject<ProductsPageContent>();
      const spy = vi.spyOn(TestBed.inject(ProductsPageService), 'toggleFeatures');
      spy.mockReturnValueOnce(first).mockReturnValueOnce(second);
      const before = component.content()!.featuresEnabled;

      component.toggleFeatures(!before);
      component.toggleFeatures(before);
      expect(component.content()!.featuresEnabled).toBe(before);

      first.error(new ApiError(500, 'Stale failure'));
      await settle(fixture);
      expect(component.content()!.featuresEnabled).toBe(before);
      expect(toast).not.toHaveBeenCalled();

      second.next({ ...component.content()!, featuresEnabled: before });
      second.complete();
      await settle(fixture);
      expect(component.content()!.featuresEnabled).toBe(before);
      expect(toast).not.toHaveBeenCalled();
    });

    it('keeps the new switch values when the requests work', async () => {
      const fixture = await render();
      const component = page(fixture);
      const features = !component.content()!.featuresEnabled;
      const sectors = !component.content()!.sectorsEnabled;

      component.toggleFeatures(features);
      await settle(fixture);
      component.toggleSectors(sectors);
      await settle(fixture);

      expect(component.content()!.featuresEnabled).toBe(features);
      expect(component.content()!.sectorsEnabled).toBe(sectors);
    });
  });
});
