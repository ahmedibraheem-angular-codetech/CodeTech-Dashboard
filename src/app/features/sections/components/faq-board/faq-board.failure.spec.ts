import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';

import { authSession } from '../../../../core/auth/auth-session.fixture';
import { AuthService } from '../../../../core/auth/auth.service';
import { ApiError } from '../../../../core/http/api-error';
import { LanguageService } from '../../../../core/services/language.service';
import { FaqService } from '../../services/faq.service';
import { FaqBoard } from './faq-board';

const FAQ_GRANTS = ['faqs.view', 'faqs.create', 'faqs.update', 'faqs.delete'] as const;

async function settle(fixture: ComponentFixture<FaqBoard>): Promise<void> {
  fixture.detectChanges();
  await fixture.whenStable();
  await new Promise((resolve) => setTimeout(resolve, 0));
  fixture.detectChanges();
}

describe('FaqBoard failure toasts', () => {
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
  });

  async function render(createCategory = vi.fn(() => of({
    id: 'c1',
    name: { ar: 'عام', en: 'General' },
    order: 1,
    published: true,
    code: '100001',
    createdAt: '2026-01-01',
  }))) {
    TestBed.configureTestingModule({
      imports: [FaqBoard],
      providers: [
        MessageService,
        {
          provide: FaqService,
          useValue: {
            listCategories: () => of([]),
            list: () => of([]),
            createCategory,
            updateCategory: vi.fn(),
            removeCategory: vi.fn(() => of(undefined)),
            create: vi.fn(),
            update: vi.fn(),
            remove: vi.fn(() => of(undefined)),
          },
        },
      ],
    });
    TestBed.inject(AuthService).session.set(
      authSession({
        token: 't',
        email: 'admin@codetech.sa',
        name: 'Admin',
        profileLoaded: true,
        permissions: [...FAQ_GRANTS],
      }),
    );
    const fixture = TestBed.createComponent(FaqBoard);
    await settle(fixture);
    return { fixture, board: fixture.componentInstance, createCategory };
  }

  it('toasts a safe backend message or localized fallback when category save fails', async () => {
    const message = 'Category name already exists.';
    const createCategory = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new ApiError(422, message)))
      .mockReturnValueOnce(throwError(() => new ApiError(500, null)));
    const { fixture, board } = await render(createCategory);
    const toast = vi.spyOn(TestBed.inject(MessageService), 'add');
    const page = board as unknown as {
      openCreateCategory(): void;
      categoryForm: FaqBoard['categoryForm'];
      save(): void;
    };

    page.openCreateCategory();
    page.categoryForm.setValue({ nameAr: 'عام', nameEn: 'General', published: true });
    page.save();
    await settle(fixture);
    expect(toast).toHaveBeenCalledWith({ severity: 'error', summary: message });

    toast.mockClear();
    page.save();
    await settle(fixture);
    expect(toast).toHaveBeenCalledWith({
      severity: 'error',
      summary: TestBed.inject(LanguageService).t('common.error'),
    });
  });
});
