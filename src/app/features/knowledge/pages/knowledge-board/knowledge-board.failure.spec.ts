import { provideRouter } from '@angular/router';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';

import { authSession } from '../../../../core/auth/auth-session.fixture';
import { AuthService } from '../../../../core/auth/auth.service';
import { ApiError } from '../../../../core/http/api-error';
import { LanguageService } from '../../../../core/services/language.service';
import { KnowledgeActions } from '../../services/knowledge-actions.service';
import { KnowledgeService } from '../../services/knowledge.service';
import { KnowledgeBoard } from './knowledge-board';

const KNOWLEDGE_GRANTS = [
  'knowledge_center.view',
  'knowledge_center.create',
  'knowledge_center.update',
  'knowledge_center.delete',
] as const;

async function settle(fixture: ComponentFixture<KnowledgeBoard>): Promise<void> {
  fixture.detectChanges();
  await fixture.whenStable();
  await new Promise((resolve) => setTimeout(resolve, 250));
  fixture.detectChanges();
}

describe('KnowledgeBoard category failure toasts', () => {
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

  async function render(
    createCategory = vi.fn(() =>
      of({
        id: 'c1',
        nameAr: 'عام',
        nameEn: 'General',
        order: 1,
        published: true,
        articleCount: 0,
        createdAt: '2026-01-01T00:00:00.000000Z',
      }),
    ),
  ) {
    TestBed.configureTestingModule({
      imports: [KnowledgeBoard],
      providers: [
        MessageService,
        provideRouter([]),
        {
          provide: KnowledgeService,
          useValue: {
            listCategories: () => of([]),
            stats: () => of(null),
            listPage: () => of({ data: [], meta: { total: 0 } }),
            createCategory,
            updateCategory: vi.fn(),
            removeCategory: vi.fn(() => of(undefined)),
          },
        },
        {
          provide: KnowledgeActions,
          useValue: {
            remove: vi.fn(),
            toggleFeatured: vi.fn(),
            changeStatus: vi.fn(),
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
        permissions: [...KNOWLEDGE_GRANTS],
      }),
    );
    const fixture = TestBed.createComponent(KnowledgeBoard);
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
      categoryForm: KnowledgeBoard['categoryForm'];
      saveCategory(): void;
    };

    page.openCreateCategory();
    page.categoryForm.setValue({ nameAr: 'عام', nameEn: 'General', published: true });
    page.saveCategory();
    await settle(fixture);
    expect(toast).toHaveBeenCalledWith({ severity: 'error', summary: message });

    toast.mockClear();
    page.saveCategory();
    await settle(fixture);
    expect(toast).toHaveBeenCalledWith({
      severity: 'error',
      summary: TestBed.inject(LanguageService).t('common.error'),
    });
  });
});
