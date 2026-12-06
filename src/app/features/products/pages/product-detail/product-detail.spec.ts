import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Subject, of, throwError } from 'rxjs';

import { authSession } from '../../../../core/auth/auth-session.fixture';
import { AuthService } from '../../../../core/auth/auth.service';
import { LanguageService } from '../../../../core/services/language.service';
import { API_LATENCY_MS } from '../../../../core/config/latency';
import type { ProductDetailRemovable } from './product-detail.types';
import type { Product } from '../../models/product.model';
import { PRODUCTS_SEED, ProductsMemoryService } from '../../testing/products.memory';
import { ProductsService } from '../../services/products.service';
import { ProductDetailPage } from './product-detail';

type DetailHarness = ProductDetailPage & {
  selectTab(value: string | number | undefined): void;
  removeItem(key: ProductDetailRemovable, index: number): void;
  onRemoveItem(event: { list: ProductDetailRemovable; index: number }): Promise<void>;
  removeProduct(): Promise<void>;
  copyCode(code: string): Promise<void>;
  retry(): void;
};

function confirmOf(component: ProductDetailPage) {
  return (
    component as unknown as { confirm(): { ask(options: unknown): Promise<boolean> } }
  ).confirm();
}

const PRODUCT_GRANTS = [
  'products.view',
  'products.create',
  'products.update',
  'products.delete',
] as const;

describe('ProductDetailPage', () => {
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

  afterEach(() => vi.unstubAllGlobals());

  async function render(id = 'info-system', prepare?: (api: ProductsService) => void) {
    TestBed.configureTestingModule({
      imports: [ProductDetailPage],
      providers: [
        MessageService,
        { provide: API_LATENCY_MS, useValue: 0 },
        { provide: ProductsService, useClass: ProductsMemoryService },
        provideRouter([]),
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
    prepare?.(TestBed.inject(ProductsService));
    const fixture = TestBed.createComponent(ProductDetailPage);
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  function page(fixture: Awaited<ReturnType<typeof render>>): DetailHarness {
    return fixture.componentInstance as DetailHarness;
  }

  it('exposes the six detail tabs and renders the info panel by default', async () => {
    const fixture = await render();
    const component = page(fixture);
    const root: HTMLElement = fixture.nativeElement;

    expect(component.tabs.map((tab) => tab.id)).toEqual([
      'info',
      'sectors',
      'offer',
      'units',
      'identity',
      'faq',
    ]);
    expect(root.querySelector('app-page-tabs')).not.toBeNull();
    expect(root.querySelector('app-product-detail-info')).not.toBeNull();
    expect(component.item()?.id).toBe('info-system');
    expect(component.item()!.stats.length).toBeGreaterThan(1);
    expect(component.item()!.units.length).toBeGreaterThan(1);
    expect(component.item()!.identity.length).toBeGreaterThan(1);
  });

  it('follows the active language without a reload', async () => {
    const fixture = await render();
    const root: HTMLElement = fixture.nativeElement;

    expect(root.querySelector('h1')?.textContent).toContain('نظام إدارة خدمات تقنية المعلومات');

    TestBed.inject(LanguageService).set('en');
    fixture.detectChanges();

    expect(root.querySelector('h1')?.textContent).toContain('IT services management system');
    expect(page(fixture).locale()).toBe('en');
  });

  it('switches the visible tab panels', async () => {
    const fixture = await render();
    const component = page(fixture);
    const root: HTMLElement = fixture.nativeElement;

    for (const [tabId, selector] of [
      ['sectors', 'app-product-detail-sectors'],
      ['offer', 'app-product-detail-offer'],
      ['units', 'app-product-detail-units'],
      ['identity', 'app-product-detail-identity'],
      ['faq', 'app-product-detail-faq'],
      ['info', 'app-product-detail-info'],
    ] as const) {
      component.selectTab(tabId);
      fixture.detectChanges();
      expect(root.querySelector(selector)).not.toBeNull();
    }
  });

  it('clamps statIndex when the selected last stat is removed', async () => {
    const fixture = await render();
    const component = page(fixture);
    const before = component.item()!.stats.length;
    expect(before).toBeGreaterThanOrEqual(2);

    component.statIndex.set(before - 1);
    component.removeItem('stats', before - 1);
    fixture.detectChanges();

    expect(component.item()!.stats).toHaveLength(before - 1);
    expect(component.statIndex()).toBe(before - 2);
  });

  it('decrements statIndex when an earlier stat than the selection is removed', async () => {
    const fixture = await render();
    const component = page(fixture);
    const before = component.item()!.stats.length;
    expect(before).toBeGreaterThanOrEqual(3);

    component.statIndex.set(2);
    component.removeItem('stats', 0);
    fixture.detectChanges();

    expect(component.item()!.stats).toHaveLength(before - 1);
    expect(component.statIndex()).toBe(1);
  });

  it('keeps statIndex when the selected middle stat is removed and a later item remains', async () => {
    const fixture = await render();
    const component = page(fixture);
    const before = component.item()!.stats.length;
    expect(before).toBeGreaterThanOrEqual(3);

    component.statIndex.set(1);
    const nextLabel = component.item()!.stats[2].value;
    component.removeItem('stats', 1);
    fixture.detectChanges();

    expect(component.item()!.stats).toHaveLength(before - 1);
    expect(component.statIndex()).toBe(1);
    expect(component.item()!.stats[1].value).toBe(nextLabel);
  });

  it('clamps unitIndex after removing the last unit', async () => {
    const fixture = await render();
    const component = page(fixture);
    const before = component.item()!.units.length;
    expect(before).toBeGreaterThanOrEqual(2);

    component.unitIndex.set(before - 1);
    component.removeItem('units', before - 1);
    fixture.detectChanges();

    expect(component.item()!.units).toHaveLength(before - 1);
    expect(component.unitIndex()).toBe(before - 2);
  });

  it('decrements unitIndex when removing a unit before the selection', async () => {
    const fixture = await render();
    const component = page(fixture);
    expect(component.item()!.units.length).toBeGreaterThanOrEqual(3);

    component.unitIndex.set(2);
    component.removeItem('units', 0);
    fixture.detectChanges();

    expect(component.unitIndex()).toBe(1);
  });

  it('clamps identityIndex after removing the last identity item', async () => {
    const fixture = await render();
    const component = page(fixture);
    const before = component.item()!.identity.length;
    expect(before).toBeGreaterThanOrEqual(2);

    component.identityIndex.set(before - 1);
    component.removeItem('identity', before - 1);
    fixture.detectChanges();

    expect(component.item()!.identity).toHaveLength(before - 1);
    expect(component.identityIndex()).toBe(before - 2);
  });

  it('decrements identityIndex when removing an earlier identity item', async () => {
    const fixture = await render();
    const component = page(fixture);
    expect(component.item()!.identity.length).toBeGreaterThanOrEqual(3);

    component.identityIndex.set(2);
    component.removeItem('identity', 1);
    fixture.detectChanges();

    expect(component.identityIndex()).toBe(1);
  });

  it('does not remove from an indexed list when only one item remains', async () => {
    const fixture = await render();
    const component = page(fixture);

    while (component.item()!.stats.length > 1) {
      component.removeItem('stats', 0);
    }
    fixture.detectChanges();
    expect(component.item()!.stats).toHaveLength(1);

    const only = component.item()!.stats[0];
    component.removeItem('stats', 0);
    fixture.detectChanges();

    expect(component.item()!.stats).toHaveLength(1);
    expect(component.item()!.stats[0]).toEqual(only);
  });

  describe('load failures', () => {
    it('shows an error state with a retry instead of a permanent spinner', async () => {
      const fixture = await render('info-system', (api) => {
        vi.spyOn(api, 'get').mockReturnValue(throwError(() => new Error('boom')));
      });
      const component = page(fixture);
      const root: HTMLElement = fixture.nativeElement;

      expect(component.status()).toBe('error');
      expect(component.item()).toBeNull();
      expect(root.querySelector('app-state-view p-progress-spinner')).toBeNull();
      expect(root.querySelector('app-state-view .pi-exclamation-circle')).not.toBeNull();
      expect(root.querySelector('app-state-view button')).not.toBeNull();
    });

    it('reloads the product when retry is pressed', async () => {
      const fixture = await render('info-system', (api) => {
        vi.spyOn(api, 'get').mockReturnValueOnce(throwError(() => new Error('boom')));
      });
      const component = page(fixture);
      expect(component.status()).toBe('error');

      component.retry();
      await new Promise((resolve) => setTimeout(resolve, 20));
      await fixture.whenStable();
      fixture.detectChanges();

      expect(component.status()).toBe('ready');
      expect(component.item()?.id).toBe('info-system');
      expect(fixture.nativeElement.querySelector('app-state-view')).toBeNull();
    });

    it('keeps the not-found state for a missing product', async () => {
      const fixture = await render('does-not-exist');
      expect(page(fixture).status()).toBe('missing');
      expect(fixture.nativeElement.querySelector('app-state-view .pi-inbox')).not.toBeNull();
    });

    it('ignores a stale response that arrives after a newer load', async () => {
      const pending: { id: string; subject: Subject<Product | null> }[] = [];
      const fixture = await render('info-system', (api) => {
        vi.spyOn(api, 'get').mockImplementation((id: string) => {
          const subject = new Subject<Product | null>();
          pending.push({ id, subject });
          return subject;
        });
      });
      const component = page(fixture);
      fixture.componentRef.setInput('id', 'info-system-2');
      fixture.detectChanges();
      expect(pending.map((call) => call.id)).toEqual(['info-system', 'info-system-2']);

      const find = (id: string) => structuredClone(PRODUCTS_SEED.find((item) => item.id === id)!);
      pending[1]!.subject.next(find('info-system-2'));
      pending[0]!.subject.next(find('info-system'));
      fixture.detectChanges();

      expect(component.item()?.id).toBe('info-system-2');
      expect(component.status()).toBe('ready');
    });
  });

  describe('removing a list item', () => {
    const askMock = (component: ProductDetailPage, answer: boolean) =>
      vi.spyOn(confirmOf(component), 'ask').mockResolvedValue(answer);

    it('asks for confirmation and does not remove or save when it is declined', async () => {
      const fixture = await render();
      const component = page(fixture);
      const save = vi.spyOn(TestBed.inject(ProductsService), 'save');
      const ask = askMock(component, false);
      const before = component.item()!.stats.length;

      await component.onRemoveItem({ list: 'stats', index: 0 });

      expect(ask).toHaveBeenCalledTimes(1);
      expect(component.item()!.stats).toHaveLength(before);
      expect(save).not.toHaveBeenCalled();
    });

    it('removes and saves once the confirmation is accepted', async () => {
      const fixture = await render();
      const component = page(fixture);
      const save = vi.spyOn(TestBed.inject(ProductsService), 'save');
      askMock(component, true);
      const before = component.item()!.stats.length;

      await component.onRemoveItem({ list: 'stats', index: 0 });

      expect(component.item()!.stats).toHaveLength(before - 1);
      expect(save).toHaveBeenCalledTimes(1);
    });

    it('does not ask when the list has a single item left', async () => {
      const fixture = await render();
      const component = page(fixture);
      while (component.item()!.stats.length > 1) {
        component.removeItem('stats', 0);
      }
      const ask = askMock(component, true);

      await component.onRemoveItem({ list: 'stats', index: 0 });

      expect(ask).not.toHaveBeenCalled();
    });

    it('rolls the list and the selection back and shows an error when saving fails', async () => {
      const fixture = await render();
      const component = page(fixture);
      const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
      vi.spyOn(TestBed.inject(ProductsService), 'save').mockReturnValue(
        throwError(() => new Error('offline')),
      );
      const original = component.item()!;
      const before = original.stats.length;
      component.statIndex.set(before - 1);

      component.removeItem('stats', before - 1);

      expect(component.item()).toBe(original);
      expect(component.item()!.stats).toHaveLength(before);
      expect(component.statIndex()).toBe(before - 1);
      expect(toast).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error' }));
    });

    it('reloads the server copy when a later edit was stacked on the failed one', async () => {
      const fixture = await render();
      const component = page(fixture);
      const api = TestBed.inject(ProductsService);
      const first = new Subject<Product>();
      vi.spyOn(api, 'save').mockReturnValueOnce(first).mockReturnValue(of(component.item()!));
      const get = vi.spyOn(api, 'get');
      const before = component.item()!.stats.length;

      component.removeItem('stats', 0);
      component.removeItem('stats', 0);
      expect(component.item()!.stats).toHaveLength(before - 2);
      first.error(new Error('offline'));
      await new Promise((resolve) => setTimeout(resolve, 20));
      await fixture.whenStable();

      expect(get).toHaveBeenCalledWith('info-system');
      expect(component.item()!.stats).toHaveLength(before);
    });
  });

  describe('deleting the product', () => {
    it('shows an error and stays on the page when the delete fails', async () => {
      const fixture = await render();
      const component = page(fixture);
      const api = TestBed.inject(ProductsService);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
      const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
      vi.spyOn(confirmOf(component), 'ask').mockResolvedValue(true);
      vi.spyOn(api, 'remove').mockReturnValue(throwError(() => new Error('offline')));

      await component.removeProduct();

      expect(toast).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error' }));
      expect(toast).not.toHaveBeenCalledWith(expect.objectContaining({ severity: 'success' }));
      expect(navigate).not.toHaveBeenCalled();
      expect(component.item()?.id).toBe('info-system');
    });

    it('navigates back to the list after a successful delete', async () => {
      const fixture = await render();
      const component = page(fixture);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      vi.spyOn(confirmOf(component), 'ask').mockResolvedValue(true);

      await component.removeProduct();
      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(navigate).toHaveBeenCalledWith(['/products']);
    });
  });

  describe('copying the product code', () => {
    it('writes the code to the clipboard', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      vi.stubGlobal('navigator', { clipboard: { writeText } });
      const component = page(await render());

      await component.copyCode('info-system');

      expect(writeText).toHaveBeenCalledWith('info-system');
    });

    it('shows an error instead of throwing when the clipboard rejects', async () => {
      const component = page(await render());
      vi.stubGlobal('navigator', {
        clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      });
      const toast = vi.spyOn(TestBed.inject(MessageService), 'add');

      await expect(component.copyCode('info-system')).resolves.toBeUndefined();

      expect(toast).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error' }));
    });

    it('shows an error when the Clipboard API is unavailable', async () => {
      const component = page(await render());
      vi.stubGlobal('navigator', { clipboard: undefined });
      const toast = vi.spyOn(TestBed.inject(MessageService), 'add');

      await component.copyCode('info-system');

      expect(toast).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error' }));
    });
  });
});
