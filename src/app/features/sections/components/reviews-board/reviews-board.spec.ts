import { emptyMediaDraft } from '../../../../core/media/localized-media';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { Subject, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { authSession } from '../../../../core/auth/auth-session.fixture';
import { AuthService } from '../../../../core/auth/auth.service';
import { ApiError } from '../../../../core/http/api-error';
import { LanguageService } from '../../../../core/services/language.service';
import type { Review, ReviewContentDraft, ReviewMediaDraft } from '../../models/review.model';
import { ReviewsService } from '../../services/reviews.service';
import { ReviewsBoard } from './reviews-board';

const sample: Review = {
  id: '7',
  externalId: '000007',
  rating: 5,
  published: true,
  photo: {
    ar: {
      uuid: 'photo-uuid',
      url: 'https://cdn.test/portrait.png',
      name: 'portrait',
      fileName: 'portrait.png',
      size: 10,
    },
    en: null,
  },
  video: {
    ar: {
      uuid: 'video-uuid',
      url: 'https://cdn.test/clip.mp4',
      name: 'clip',
      fileName: 'clip.mp4',
      size: 20,
    },
    en: null,
  },
  createdAt: '2026-11-01T12:00:00.000000Z',
  sortOrder: 1,
  texts: {
    ar: { name: 'محمد', role: 'مدير', quote: 'رائع' },
    en: { name: 'Mohamed', role: 'Manager', quote: 'Great' },
  },
};

const GRANTS = [
  'testimonials.view',
  'testimonials.create',
  'testimonials.update',
  'testimonials.delete',
] as const;

interface BoardHarness {
  form: ReviewsBoard['form'];
  loadFailed: ReviewsBoard['loadFailed'];
  loading: ReviewsBoard['loading'];
  visible: ReviewsBoard['visible'];
  avatarUrl(review: Review): string;
  mediaUrl(review: Review): string;
  mediaKind(review: Review): 'video' | 'image';
  reload(): void;
  addReview(): void;
  editReview(review: Review): void;
  save(): void;
  setPublished(review: Review, published: boolean): void;
  exportRows(): void;
}

async function settle(fixture: ComponentFixture<ReviewsBoard>): Promise<void> {
  fixture.detectChanges();
  await fixture.whenStable();
  // The board debounces its list query, so let the timer elapse before asserting.
  await new Promise((resolve) => setTimeout(resolve, 200));
  fixture.detectChanges();
}

describe('ReviewsBoard', () => {
  async function render(api: Partial<ReviewsService> = {}) {
    const list = vi.fn(() => of([sample]));
    const page = vi.fn(() => of({ items: [sample], total: 1 }));
    const create = vi.fn((draft: ReviewContentDraft, media: ReviewMediaDraft) =>
      of({
        ...sample,
        id: '99',
        externalId: '000099',
        rating: draft.rating,
        published: draft.published,
        texts: draft.texts,
        photo: media.photo.ar.kind === 'clear' ? { ar: null, en: null } : sample.photo,
      }),
    );
    const update = vi.fn((id: string, draft: ReviewContentDraft) =>
      of({ ...sample, id, rating: draft.rating, published: draft.published, texts: draft.texts }),
    );
    const setPublished = vi.fn((id: string, published: boolean) =>
      of({ ...sample, id, published }),
    );
    const remove = vi.fn(() => of(undefined));
    const exportCsv = vi.fn(() => of(new Blob(['id\n'], { type: 'text/csv' })));

    TestBed.configureTestingModule({
      imports: [ReviewsBoard],
      providers: [
        MessageService,
        {
          provide: ReviewsService,
          useValue: {
            list,
            page,
            create,
            update,
            setPublished,
            remove,
            exportCsv,
            ...api,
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
        permissions: [...GRANTS],
      }),
    );

    const fixture = TestBed.createComponent(ReviewsBoard);
    await settle(fixture);
    return {
      fixture,
      board: fixture.componentInstance as unknown as BoardHarness,
      root: fixture.nativeElement as HTMLElement,
      list,
      page,
      create,
      update,
      setPublished,
      remove,
      exportCsv,
    };
  }

  it('loads bilingual reviews and maps photo/video for the card', async () => {
    const { root, board } = await render();
    expect(root.textContent).toContain('محمد');
    expect(board.avatarUrl(sample)).toBe('https://cdn.test/portrait.png');
    expect(board.mediaKind(sample)).toBe('video');
    expect(board.mediaUrl(sample)).toBe('https://cdn.test/portrait.png');
  });

  it('shows the saved photo and video when opening the editor', async () => {
    const { fixture, board } = await render();
    (board as unknown as { editReview(r: Review): void }).editReview(sample);
    await settle(fixture);
    expect(document.body.querySelectorAll('.image-file').length).toBeGreaterThanOrEqual(2);
    expect(document.body.textContent).toContain('portrait.png');
    expect(document.body.textContent).toContain('clip.mp4');
  });

  it('shows error state and reloads the list on retry', async () => {
    const page$ = new Subject<{ items: Review[]; total: number }>();
    const page = vi.fn(() => page$.asObservable());
    const { fixture, board, root } = await render({ page } as Partial<ReviewsService>);

    page$.error(new Error('boom'));
    await settle(fixture);
    expect(board.loadFailed()).toBe(true);
    expect(root.querySelector('app-state-view')).toBeTruthy();

    const retry$ = new Subject<{ items: Review[]; total: number }>();
    page.mockImplementationOnce(() => retry$.asObservable());
    board.reload();
    expect(board.loading()).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 200));
    retry$.next({ items: [sample], total: 1 });
    retry$.complete();
    await settle(fixture);
    expect(board.loadFailed()).toBe(false);
    expect(root.textContent).toContain('محمد');
  });

  it('creates a review with rating and media draft from the editor', async () => {
    const { board, fixture, create } = await render();
    board.addReview();
    await settle(fixture);
    board.form.setValue({
      nameAr: 'سارة',
      nameEn: 'Sara',
      roleAr: 'مصممة',
      roleEn: 'Designer',
      quoteAr: 'ممتاز',
      quoteEn: 'Excellent',
      rating: 4,
      published: true,
    });
    board.save();
    await settle(fixture);

    expect(create).toHaveBeenCalledWith(
      {
        rating: 4,
        published: true,
        texts: {
          ar: { name: 'سارة', role: 'مصممة', quote: 'ممتاز' },
          en: { name: 'Sara', role: 'Designer', quote: 'Excellent' },
        },
      },
      { photo: emptyMediaDraft(), video: emptyMediaDraft() },
    );
  });

  it('updates without clearing media when the editor omits photo/video', async () => {
    const { board, fixture, update } = await render();
    board.editReview(sample);
    await settle(fixture);
    board.form.controls.quoteEn.setValue('Updated quote');
    board.save();
    await settle(fixture);

    expect(update).toHaveBeenCalledWith(
      '7',
      expect.objectContaining({
        texts: expect.objectContaining({
          en: expect.objectContaining({ quote: 'Updated quote' }),
        }),
      }),
      { photo: emptyMediaDraft(), video: emptyMediaDraft() },
    );
  });

  it('rolls publish state back when the API fails', async () => {
    const setPublished = vi.fn(() => throwError(() => new Error('nope')));
    const { board, fixture } = await render({ setPublished } as Partial<ReviewsService>);
    board.setPublished(sample, false);
    await settle(fixture);
    expect(board.visible().find((row) => row.id === '7')?.published).toBe(true);
  });

  it('toasts a safe backend message or localized fallback when create fails', async () => {
    const message = 'Review quote is required.';
    const create = vi.fn(() => throwError(() => new ApiError(422, message)));
    const { board, fixture } = await render({ create } as Partial<ReviewsService>);
    const toast = vi.spyOn(TestBed.inject(MessageService), 'add');

    board.addReview();
    await settle(fixture);
    board.form.setValue({
      nameAr: 'سارة',
      nameEn: 'Sara',
      roleAr: 'مصممة',
      roleEn: 'Designer',
      quoteAr: 'ممتاز',
      quoteEn: 'Excellent',
      rating: 4,
      published: true,
    });
    board.save();
    await settle(fixture);

    expect(toast).toHaveBeenCalledWith({ severity: 'error', summary: message });

    toast.mockClear();
    create.mockReturnValueOnce(throwError(() => new ApiError(500, null)));
    board.save();
    await settle(fixture);

    expect(toast).toHaveBeenCalledWith({
      severity: 'error',
      summary: TestBed.inject(LanguageService).t('common.error'),
    });
  });

  it('exports CSV through the service', async () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const { board, fixture, exportCsv } = await render();
    board.exportRows();
    await settle(fixture);
    expect(exportCsv).toHaveBeenCalled();
    click.mockRestore();
  });

  it('searches the reviews and filters them by date on the client', async () => {
    const { board, fixture, list, page, root } = await render();
    const b = board as unknown as {
      searchTerm: { set(v: string): void };
      dateFilter: { set(v: string | null): void };
    };
    b.searchTerm.set('zzz-no-match');
    await settle(fixture);
    expect(list).toHaveBeenCalled();
    expect(root.querySelectorAll('app-review-card').length).toBe(0);
    b.searchTerm.set('');
    b.dateFilter.set('1999-01-01');
    await settle(fixture);
    expect(root.querySelectorAll('app-review-card').length).toBe(0);
    b.dateFilter.set(null);
    await settle(fixture);
    expect(page).toHaveBeenCalled();
    expect(root.querySelectorAll('app-review-card').length).toBe(1);
  });

  it('shows the true-empty message in Arabic and English when there are no reviews', async () => {
    const { fixture, root } = await render({
      page: vi.fn(() => of({ items: [], total: 0 })),
    } as Partial<ReviewsService>);
    const lang = TestBed.inject(LanguageService);

    lang.set('en');
    fixture.detectChanges();
    expect(root.querySelector('app-state-view')?.textContent).toContain('No Reviews Yet');

    lang.set('ar');
    fixture.detectChanges();
    expect(root.querySelector('app-state-view')?.textContent).toContain('لا توجد تقييمات بعد');
  });

  it('shows the filtered-empty message in Arabic and English when filters match nothing', async () => {
    const { board, fixture, root } = await render({
      page: vi.fn(() => of({ items: [], total: 0 })),
      list: vi.fn(() => of([])),
    } as Partial<ReviewsService>);
    const lang = TestBed.inject(LanguageService);
    const b = board as unknown as {
      statusFilter: { set(v: 'published' | 'all'): void };
      searchTerm: { set(v: string): void };
    };

    b.statusFilter.set('published');
    await settle(fixture);

    lang.set('en');
    fixture.detectChanges();
    expect(root.querySelector('app-state-view')?.textContent).toContain(
      'No Reviews Match The Current Filters',
    );

    lang.set('ar');
    fixture.detectChanges();
    expect(root.querySelector('app-state-view')?.textContent).toContain(
      'لا توجد تقييمات مطابقة للفلاتر الحالية',
    );

    b.searchTerm.set('zzz-no-match');
    await settle(fixture);
    expect(root.querySelector('app-state-view')?.textContent).toContain(
      'لا توجد تقييمات مطابقة للفلاتر الحالية',
    );
  });
});
