import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';

import { authSession } from '../../../../core/auth/auth-session.fixture';
import { AuthService } from '../../../../core/auth/auth.service';
import { API_LATENCY_MS } from '../../../../core/config/latency';
import { LanguageService } from '../../../../core/services/language.service';
import { ProductsService } from '../../services/products.service';
import { ProductsMemoryService } from '../../testing/products.memory';
import { ProductsListPage } from './products-list';

describe('ProductsListPage catalog switch (one click = one call)', () => {
  async function render() {
    TestBed.configureTestingModule({
      imports: [ProductsListPage],
      providers: [
        MessageService,
        { provide: API_LATENCY_MS, useValue: 0 },
        { provide: ProductsService, useClass: ProductsMemoryService },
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
        permissions: ['products.view', 'products.update'],
      }),
    );
    const api = TestBed.inject(ProductsService);
    const toggleCatalog = vi.spyOn(api, 'toggleCatalog');
    const fixture = TestBed.createComponent(ProductsListPage);
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, root: fixture.nativeElement as HTMLElement, toggleCatalog };
  }

  afterEach(() => {
    TestBed.inject(LanguageService).set('ar');
  });

  it('keeps the switch outside any label, named by aria-label only', async () => {
    const { root } = await render();
    const toggle = root.querySelector('.product-board__catalog p-toggleswitch');

    expect(toggle).not.toBeNull();
    expect(toggle?.closest('label')).toBeNull();
    expect(toggle?.querySelector('input')?.getAttribute('aria-label')).toBe('المنتجات');
  });

  it('calls toggleCatalog once when the switch is clicked once', async () => {
    const { fixture, root, toggleCatalog } = await render();

    root.querySelector<HTMLElement>('.product-board__catalog p-toggleswitch')?.click();
    fixture.detectChanges();

    expect(toggleCatalog).toHaveBeenCalledTimes(1);
  });

  it('calls toggleCatalog once when the switch input is clicked once', async () => {
    const { fixture, root, toggleCatalog } = await render();

    root.querySelector<HTMLInputElement>('.product-board__catalog input')?.click();
    fixture.detectChanges();

    expect(toggleCatalog).toHaveBeenCalledTimes(1);
  });
});
