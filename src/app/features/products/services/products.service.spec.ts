import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { apiUrl } from '../../../core/config/api';
import type { FileObject } from '../../../core/http/api.model';
import { blankProduct, localeText } from '../models/product.model';
import { ProductsService } from './products.service';

const LIST = apiUrl(environment.apiUrl, 'admin/products');
const PAGE = apiUrl(environment.apiUrl, 'admin/pages/products');
const MEDIA = apiUrl(environment.apiUrl, 'admin/media');

const fileDto = (overrides: Partial<FileObject> = {}): FileObject => ({
  uuid: 'media-1',
  name: 'file',
  file_name: 'file.png',
  mime_type: 'image/png',
  size: 12,
  url: 'https://cdn.test/file.png',
  download_url: 'https://cdn.test/download',
  created_at: '2026-11-01T10:00:00.000000Z',
  ...overrides,
});

const listDto = (id: number) => ({
  id,
  code: `PRD-${`${id}`.padStart(5, '0')}`,
  title: { ar: `منتج ${id}`, en: `Product ${id}` },
  description: { ar: 'وصف', en: 'Desc' },
  short_description: { ar: null, en: null },
  cover: fileDto({ uuid: `cover-${id}` }),
  thumbnail: null,
  features: [],
  status: 'published',
  slug: `product-${id}`,
  sort_order: id,
  created_at: '2026-11-01T10:00:00.000000Z',
  updated_at: '2026-11-01T10:00:00.000000Z',
});

const detailDto = (id: number, overrides: Record<string, unknown> = {}) => ({
  ...listDto(id),
  cover_title: { ar: '', en: '' },
  cover_alt: { ar: '', en: '' },
  thumbnail_title: { ar: '', en: '' },
  thumbnail_alt: { ar: '', en: '' },
  solution_title: { ar: '', en: '' },
  solution_description: { ar: '', en: '' },
  solution_image: null,
  stats: [],
  sectors: [{ id: 31, image: { ar: fileDto({ uuid: 'sec-1' }), en: null } }],
  challenges: [],
  offerings: [],
  results: [],
  advantages: [],
  integrations: [],
  modules: [],
  workflow_steps: [],
  identity_items: [],
  reasons: [],
  faqs: [],
  meta_title: { ar: '', en: '' },
  meta_keywords: { ar: [], en: [] },
  meta_description: { ar: '', en: '' },
  ...overrides,
});

describe('ProductsService (HTTP)', () => {
  let service: ProductsService;
  let http: HttpTestingController;

  async function expectRequest(url: string) {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const matches = http.match(url);
      if (matches.length === 1) {
        return matches[0];
      }
      if (matches.length > 1) {
        return http.expectOne(url);
      }
      await Promise.resolve();
    }
    return http.expectOne(url);
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([])), provideHttpClientTesting()],
    });
    service = TestBed.inject(ProductsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('lists paginated products', async () => {
    const result = firstValueFrom(service.list({ perPage: 10 }));
    const req = await expectRequest(`${LIST}?per_page=10`);
    expect(req.request.method).toBe('GET');
    req.flush({
      data: [listDto(7)],
      links: { first: null, last: null, prev: null, next: null },
      meta: {
        current_page: 1,
        from: 1,
        last_page: 1,
        path: LIST,
        per_page: 10,
        to: 1,
        total: 1,
      },
    });
    expect((await result)[0]?.id).toBe('7');
  });

  it('loads detail with bilingual sectors', async () => {
    const result = firstValueFrom(service.get('7'));
    const req = await expectRequest(`${LIST}/7`);
    req.flush({ data: detailDto(7) });
    const product = await result;
    expect(product?.sectors[0]?.image.ar.imageUuid).toBe('sec-1');
  });

  it('creates a product with mapped write body', async () => {
    const draft = {
      ...blankProduct(),
      name: localeText('منتج', 'Product'),
      summary: localeText('وصف', 'Desc'),
      features: [],
      stats: [],
      sectors: [],
      challenges: [],
      offer: [],
      results: [],
      tools: [],
      integrations: [],
      units: [],
      steps: [],
      identity: [],
      faqs: [],
      highlights: [],
    };
    const result = firstValueFrom(service.save(draft));
    const req = await expectRequest(LIST);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.title).toEqual({ ar: 'منتج', en: 'Product' });
    expect(req.request.body).not.toHaveProperty('category');
    req.flush({ data: detailDto(9) });
    expect((await result).id).toBe('9');
  });

  it('uploads blob media then PUTs coat-check UUID', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, blob: async () => new Blob(['x'], { type: 'image/png' }) })),
    );
    const draft = {
      ...blankProduct(),
      id: '7',
      name: localeText('منتج', 'Product'),
      summary: localeText('وصف', 'Desc'),
      features: [
        {
          id: 'feat-new',
          title: localeText('ميزة', 'Feature'),
          body: localeText('سطر', 'Line'),
          image: {
            ar: {
              imageName: 'f.png',
              imageUrl: 'blob:https://local/feature',
              imageUuid: null,
            },
            en: { imageName: '', imageUrl: '', imageUuid: null },
          },
        },
      ],
      stats: [],
      sectors: [],
      challenges: [],
      offer: [],
      results: [],
      tools: [],
      integrations: [],
      units: [],
      steps: [],
      identity: [],
      faqs: [],
      highlights: [],
    };
    const result = firstValueFrom(service.save(draft));
    const upload = await expectRequest(MEDIA);
    expect(upload.request.method).toBe('POST');
    upload.flush({ data: fileDto({ uuid: 'uploaded-feat' }) });
    const put = await expectRequest(`${LIST}/7`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body.features[0].icon).toBe('uploaded-feat');
    put.flush({ data: detailDto(7) });
    await result;
    vi.unstubAllGlobals();
  });

  it('publishes through the status endpoint', async () => {
    const result = firstValueFrom(service.setPublished('7', false));
    const req = await expectRequest(`${LIST}/7/status`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ status: 'draft' });
    req.flush({ data: detailDto(7, { status: 'draft' }) });
    expect((await result).published).toBe(false);
  });

  it('loads catalog visibility from the products page', async () => {
    const result = firstValueFrom(service.loadCatalogVisibility());
    const req = await expectRequest(PAGE);
    req.flush({
      data: {
        sections: {
          why_visible: true,
          sectors_visible: true,
          products_visible: true,
        },
        features: [],
        sectors: [],
      },
    });
    expect(await result).toBe(true);
    expect(service.catalogVisible()).toBe(true);
  });

  describe('retrying a failed save after uploads', () => {
    const blob = (url: string, name: string) => ({
      imageUrl: url,
      imageName: name,
      imageUuid: null,
    });
    const empty = { imageUrl: '', imageName: '', imageUuid: null };

    const draftWith = (cover: { ar: typeof empty; en: typeof empty }, id = '7') => ({
      ...blankProduct(),
      id,
      name: localeText('منتج', 'Product'),
      summary: localeText('وصف', 'Desc'),
      cover,
      features: [],
      stats: [],
      sectors: [],
      challenges: [],
      offer: [],
      results: [],
      tools: [],
      integrations: [],
      units: [],
      steps: [],
      identity: [],
      faqs: [],
      highlights: [],
    });

    const fileName = (req: { request: { body: FormData } }) =>
      (req.request.body.get('file') as File).name;

    async function takeUploads(count: number) {
      const taken: ReturnType<typeof http.match> = [];
      for (let attempt = 0; attempt < 50 && taken.length < count; attempt += 1) {
        taken.push(...http.match(MEDIA));
        await Promise.resolve();
      }
      return taken;
    }

    async function failedSaveWithUpload(draft: ReturnType<typeof draftWith>, uuid: string) {
      const attempt = firstValueFrom(service.save(draft)).catch((error: unknown) => error);
      (await expectRequest(MEDIA)).flush({ data: fileDto({ uuid }) });
      (await expectRequest(`${LIST}/${draft.id}`)).flush(
        { message: 'invalid' },
        { status: 422, statusText: 'Unprocessable Entity' },
      );
      await attempt;
    }

    beforeEach(() => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({ ok: true, blob: async () => new Blob(['x'], { type: 'image/png' }) })),
      );
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    });

    it('reuses the uploaded ticket when the save is retried, and sends the same body', async () => {
      const draft = draftWith({ ar: blob('blob:https://local/cover', 'cover.png'), en: empty });

      const first = firstValueFrom(service.save(draft)).catch((error: unknown) => error);
      (await expectRequest(MEDIA)).flush({ data: fileDto({ uuid: 'uploaded-cover' }) });
      const failed = await expectRequest(`${LIST}/7`);
      expect(failed.request.body.cover).toEqual({ ar: 'uploaded-cover', en: null });
      const firstBody = structuredClone(failed.request.body);
      failed.flush(
        { message: 'invalid', errors: { 'title.ar': ['required'] } },
        { status: 422, statusText: 'Unprocessable Entity' },
      );
      expect(await first).toBeInstanceOf(HttpErrorResponse);

      // Same draft again: it still holds the blob URL, exactly like the editor after an error.
      const retry = firstValueFrom(service.save(draft));
      const put = await expectRequest(`${LIST}/7`);
      http.expectNone(MEDIA);
      expect(put.request.body).toEqual(firstBody);
      put.flush({ data: detailDto(7) });
      await retry;
    });

    it('re-uploads only the files whose upload did not finish before the failure', async () => {
      const draft = draftWith({
        ar: blob('blob:https://local/cover-ar', 'cover-ar.png'),
        en: blob('blob:https://local/cover-en', 'cover-en.png'),
      });

      const first = firstValueFrom(service.save(draft)).catch((error: unknown) => error);
      const uploads = await takeUploads(2);
      expect(uploads.map(fileName).sort()).toEqual(['cover-ar.png', 'cover-en.png']);
      const ar = uploads.find((req) => fileName(req) === 'cover-ar.png');
      const en = uploads.find((req) => fileName(req) === 'cover-en.png');
      ar?.flush({ data: fileDto({ uuid: 'uuid-ar' }) });
      en?.flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
      expect(await first).toBeInstanceOf(HttpErrorResponse);
      http.expectNone(`${LIST}/7`);

      const retry = firstValueFrom(service.save(draft));
      const reUpload = await expectRequest(MEDIA);
      expect(fileName(reUpload)).toBe('cover-en.png');
      reUpload.flush({ data: fileDto({ uuid: 'uuid-en' }) });
      const put = await expectRequest(`${LIST}/7`);
      expect(put.request.body.cover).toEqual({ ar: 'uuid-ar', en: 'uuid-en' });
      put.flush({ data: detailDto(7) });
      await retry;
    });

    it('uploads a replaced file and never sends the ticket of a file the draft dropped', async () => {
      // Same file name on purpose: a ticket must follow the blob, not the name.
      const original = draftWith({ ar: blob('blob:https://local/old', 'photo.png'), en: empty });
      await failedSaveWithUpload(original, 'uuid-old');

      const replaced = draftWith({ ar: blob('blob:https://local/new', 'photo.png'), en: empty });
      const retry = firstValueFrom(service.save(replaced));
      const upload = await expectRequest(MEDIA);
      upload.flush({ data: fileDto({ uuid: 'uuid-new' }) });
      const put = await expectRequest(`${LIST}/7`);
      expect(put.request.body.cover).toEqual({ ar: 'uuid-new', en: null });
      put.flush({ data: detailDto(7) });
      await retry;

      // The old file is not in any draft anymore, so its ticket was dropped, not kept around.
      const back = firstValueFrom(service.save(original));
      const again = await expectRequest(MEDIA);
      again.flush({ data: fileDto({ uuid: 'uuid-old-2' }) });
      const last = await expectRequest(`${LIST}/7`);
      expect(last.request.body.cover).toEqual({ ar: 'uuid-old-2', en: null });
      last.flush({ data: detailDto(7) });
      await back;
    });

    it('uses a ticket once: after a successful save the same blob is uploaded afresh', async () => {
      const draft = draftWith({ ar: blob('blob:https://local/cover', 'cover.png'), en: empty });

      const saved = firstValueFrom(service.save(draft));
      (await expectRequest(MEDIA)).flush({ data: fileDto({ uuid: 'uuid-1' }) });
      (await expectRequest(`${LIST}/7`)).flush({ data: detailDto(7) });
      await saved;

      const again = firstValueFrom(service.save(draft));
      (await expectRequest(MEDIA)).flush({ data: fileDto({ uuid: 'uuid-2' }) });
      const put = await expectRequest(`${LIST}/7`);
      expect(put.request.body.cover).toEqual({ ar: 'uuid-2', en: null });
      put.flush({ data: detailDto(7) });
      await again;
    });

    it('reuses the ticket without reading the blob again while it is younger than 23 hours', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      const draft = draftWith({ ar: blob('blob:https://local/cover', 'cover.png'), en: empty });
      await failedSaveWithUpload(draft, 'uuid-kept');
      const reads = vi.mocked(fetch).mock.calls.length;

      vi.setSystemTime(Date.now() + 22 * 60 * 60 * 1000);
      const retry = firstValueFrom(service.save(draft));
      const put = await expectRequest(`${LIST}/7`);
      http.expectNone(MEDIA);
      expect(put.request.body.cover).toEqual({ ar: 'uuid-kept', en: null });
      expect(vi.mocked(fetch).mock.calls.length).toBe(reads);
      put.flush({ data: detailDto(7) });
      await retry;
    });

    it('uploads the file again once its ticket is older than 23 hours', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      const draft = draftWith({ ar: blob('blob:https://local/cover', 'cover.png'), en: empty });
      await failedSaveWithUpload(draft, 'uuid-stale');

      vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000);
      const retry = firstValueFrom(service.save(draft));
      (await expectRequest(MEDIA)).flush({ data: fileDto({ uuid: 'uuid-fresh' }) });
      const put = await expectRequest(`${LIST}/7`);
      expect(put.request.body.cover).toEqual({ ar: 'uuid-fresh', en: null });
      put.flush({ data: detailDto(7) });
      await retry;
    });

    it('drops the tickets of a draft that is no longer saved when another product is saved', async () => {
      const draftA = draftWith({ ar: blob('blob:https://local/a', 'a.png'), en: empty });
      await failedSaveWithUpload(draftA, 'uuid-a');

      const draftB = draftWith({ ar: empty, en: empty }, '8');
      const savedB = firstValueFrom(service.save(draftB));
      (await expectRequest(`${LIST}/8`)).flush({ data: detailDto(8) });
      await savedB;

      const retryA = firstValueFrom(service.save(draftA));
      const upload = await expectRequest(MEDIA);
      expect(fileName(upload)).toBe('a.png');
      upload.flush({ data: fileDto({ uuid: 'uuid-a-2' }) });
      const put = await expectRequest(`${LIST}/7`);
      expect(put.request.body.cover).toEqual({ ar: 'uuid-a-2', en: null });
      put.flush({ data: detailDto(7) });
      await retryA;
    });
  });
});
