import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { apiUrl } from '../../../core/config/api';
import { blankProject, localeText } from '../models/project.model';
import {
  fileDto,
  paginated,
  projectDetailDto,
  projectListDto,
  projectsPageDto,
} from '../testing/projects.memory';
import { ProjectsService } from './projects.service';

const LIST = apiUrl(environment.apiUrl, 'admin/projects');
const PAGE = apiUrl(environment.apiUrl, 'admin/pages/projects');
const MEDIA = apiUrl(environment.apiUrl, 'admin/media');
const PRODUCTS = apiUrl(environment.apiUrl, 'admin/products');

describe('ProjectsService (HTTP)', () => {
  let service: ProjectsService;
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
    service = TestBed.inject(ProjectsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.unstubAllGlobals();
  });

  it('lists paginated projects on admin/projects only', async () => {
    const result = firstValueFrom(service.list({ perPage: 10 }));
    const req = await expectRequest(`${LIST}?per_page=10`);
    expect(req.request.method).toBe('GET');
    expect(req.request.url).toContain('admin/projects');
    expect(req.request.url).not.toContain('admin/products');
    req.flush(paginated([projectListDto(7)], LIST, 1, 10));
    expect((await result)[0]?.id).toBe('7');
    http.expectNone(PRODUCTS);
  });

  it('listAll walks pages without hitting products', async () => {
    const result = firstValueFrom(service.listAll({ perPage: 1 }));
    const first = await expectRequest(`${LIST}?page=1&per_page=1`);
    first.flush({
      data: [projectListDto(1)],
      links: { first: null, last: null, prev: null, next: null },
      meta: {
        current_page: 1,
        from: 1,
        last_page: 2,
        path: LIST,
        per_page: 1,
        to: 1,
        total: 2,
      },
    });
    const second = await expectRequest(`${LIST}?page=2&per_page=1`);
    second.flush({
      data: [projectListDto(2)],
      links: { first: null, last: null, prev: null, next: null },
      meta: {
        current_page: 2,
        from: 2,
        last_page: 2,
        path: LIST,
        per_page: 1,
        to: 2,
        total: 2,
      },
    });
    const items = await result;
    expect(items.map((item) => item.id)).toEqual(['1', '2']);
    http.expectNone((request) => request.url.includes('admin/products'));
  });

  it('loads detail and returns null on 404', async () => {
    const result = firstValueFrom(service.get('7'));
    (await expectRequest(`${LIST}/7`)).flush({ data: projectDetailDto(7) });
    expect((await result)?.identityButtons[0]?.images).toHaveLength(4);

    const missing = firstValueFrom(service.get('404'));
    http
      .expectOne(`${LIST}/404`)
      .flush({ message: 'Not found' }, { status: 404, statusText: 'Not Found' });
    expect(await missing).toBeNull();
  });

  it('creates a project with mapped write body', async () => {
    const draft = {
      ...blankProject(),
      name: localeText('مشروع', 'Project'),
      summary: localeText('وصف', 'Desc'),
      categories: [],
      aboutCards: [],
      challenges: [],
      tools: [],
      solutions: [],
      gallery: [],
      features: [],
      results: [],
      identityButtons: [],
    };
    const result = firstValueFrom(service.save(draft));
    const req = await expectRequest(LIST);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.title).toEqual({ ar: 'مشروع', en: 'Project' });
    expect(req.request.body).not.toHaveProperty('products');
    expect(req.request.body).not.toHaveProperty('services');
    req.flush({ data: projectDetailDto(9) }, { status: 201, statusText: 'Created' });
    expect((await result).id).toBe('9');
  });

  it('uploads blob media then PUTs coat-check UUID', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, blob: async () => new Blob(['x'], { type: 'image/png' }) })),
    );
    const draft = {
      ...blankProject(),
      id: '7',
      name: localeText('مشروع', 'Project'),
      summary: localeText('وصف', 'Desc'),
      cover: {
        ar: { imageUrl: 'blob:https://local/cover', imageName: 'cover.png', imageUuid: null },
        en: { imageUrl: '', imageName: '', imageUuid: null },
      },
      categories: [],
      aboutCards: [],
      challenges: [],
      tools: [],
      solutions: [],
      gallery: [],
      features: [],
      results: [],
      identityButtons: [],
    };
    const result = firstValueFrom(service.save(draft));
    const upload = await expectRequest(MEDIA);
    expect(upload.request.method).toBe('POST');
    upload.flush({ data: fileDto({ uuid: 'uploaded-cover' }) });
    const put = await expectRequest(`${LIST}/7`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body.cover).toEqual({ ar: 'uploaded-cover', en: null });
    put.flush({ data: projectDetailDto(7) });
    await result;
    vi.unstubAllGlobals();
  });

  it('treats a picked library icon like products and services: no upload and no icon field', async () => {
    const draft = {
      ...blankProject(),
      id: '7',
      name: localeText('مشروع', 'Project'),
      categories: [
        {
          id: '11',
          title: localeText('ويب', 'Web'),
          body: localeText('', ''),
          image: {
            ar: { imageUrl: 'icon:fi-br-globe', imageName: 'fi-br-globe', imageUuid: null },
            en: { imageUrl: 'icon:fi-br-globe', imageName: 'fi-br-globe', imageUuid: null },
          },
        },
      ],
      aboutCards: [],
      challenges: [],
      tools: [],
      solutions: [],
      gallery: [],
      features: [],
      results: [],
      identityButtons: [],
    };

    const result = firstValueFrom(service.save(draft));
    const put = await expectRequest(`${LIST}/7`);
    http.expectNone(MEDIA);
    expect(put.request.body.tags[0]).toEqual(expect.objectContaining({ id: 11 }));
    expect(put.request.body.tags[0]).not.toHaveProperty('icon');
    put.flush({ data: projectDetailDto(7) });
    await result;
  });

  it('uploads a shared item image once even though both language tabs show it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, blob: async () => new Blob(['x'], { type: 'image/png' }) })),
    );
    const shared = { imageUrl: 'blob:https://local/feature', imageName: 'f.png', imageUuid: null };
    const draft = {
      ...blankProject(),
      id: '7',
      name: localeText('مشروع', 'Project'),
      categories: [],
      aboutCards: [],
      challenges: [],
      tools: [],
      solutions: [],
      gallery: [],
      results: [],
      identityButtons: [],
      features: [
        {
          id: '71',
          title: localeText('خاصية', 'Feature'),
          body: localeText('وصف', 'Body'),
          image: { ar: { ...shared }, en: { ...shared } },
        },
      ],
    };
    const result = firstValueFrom(service.save(draft));
    const upload = await expectRequest(MEDIA);
    upload.flush({ data: fileDto({ uuid: 'feature-uuid' }) });
    const put = await expectRequest(`${LIST}/7`);
    expect(put.request.body.features[0]).toEqual(
      expect.objectContaining({ id: 71, image: 'feature-uuid' }),
    );
    put.flush({ data: projectDetailDto(7) });
    await result;
    vi.unstubAllGlobals();
  });

  describe('retrying a failed save after uploads', () => {
    const blob = (url: string, name: string) => ({
      imageUrl: url,
      imageName: name,
      imageUuid: null,
    });
    const empty = { imageUrl: '', imageName: '', imageUuid: null };

    const draftWith = (cover: { ar: typeof empty; en: typeof empty }) => ({
      ...blankProject(),
      id: '7',
      name: localeText('مشروع', 'Project'),
      summary: localeText('وصف', 'Desc'),
      cover,
      categories: [],
      aboutCards: [],
      challenges: [],
      tools: [],
      solutions: [],
      gallery: [],
      features: [],
      results: [],
      identityButtons: [],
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

    beforeEach(() => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({ ok: true, blob: async () => new Blob(['x'], { type: 'image/png' }) })),
      );
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    async function failedSaveWithUpload(draft: ReturnType<typeof draftWith>, uuid: string) {
      const attempt = firstValueFrom(service.save(draft)).catch((error: unknown) => error);
      (await expectRequest(MEDIA)).flush({ data: fileDto({ uuid }) });
      (await expectRequest(`${LIST}/${draft.id}`)).flush(
        { message: 'invalid' },
        { status: 422, statusText: 'Unprocessable Entity' },
      );
      await attempt;
    }

    it('reuses the uploaded ticket when the save is retried after the project request failed', async () => {
      const draft = draftWith({ ar: blob('blob:https://local/cover', 'cover.png'), en: empty });

      const first = firstValueFrom(service.save(draft)).catch((error: unknown) => error);
      (await expectRequest(MEDIA)).flush({ data: fileDto({ uuid: 'uploaded-cover' }) });
      const failed = await expectRequest(`${LIST}/7`);
      expect(failed.request.body.cover).toEqual({ ar: 'uploaded-cover', en: null });
      failed.flush(
        { message: 'invalid', errors: { 'title.ar': ['required'] } },
        { status: 422, statusText: 'Unprocessable Entity' },
      );
      expect(await first).toBeInstanceOf(HttpErrorResponse);

      // Same draft again: it still holds the blob URL, exactly like the editor after an error.
      const retry = firstValueFrom(service.save(draft));
      const put = await expectRequest(`${LIST}/7`);
      http.expectNone(MEDIA);
      expect(put.request.body.cover).toEqual({ ar: 'uploaded-cover', en: null });
      put.flush({ data: projectDetailDto(7) });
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
      put.flush({ data: projectDetailDto(7) });
      await retry;
    });

    it('uploads a replaced file and never sends the ticket of a file the draft dropped', async () => {
      const original = draftWith({ ar: blob('blob:https://local/old', 'old.png'), en: empty });
      const first = firstValueFrom(service.save(original)).catch((error: unknown) => error);
      (await expectRequest(MEDIA)).flush({ data: fileDto({ uuid: 'uuid-old' }) });
      (await expectRequest(`${LIST}/7`)).flush(
        { message: 'invalid' },
        { status: 422, statusText: 'Unprocessable Entity' },
      );
      await first;

      const replaced = draftWith({ ar: blob('blob:https://local/new', 'new.png'), en: empty });
      const retry = firstValueFrom(service.save(replaced));
      const upload = await expectRequest(MEDIA);
      expect(fileName(upload)).toBe('new.png');
      upload.flush({ data: fileDto({ uuid: 'uuid-new' }) });
      const put = await expectRequest(`${LIST}/7`);
      expect(put.request.body.cover).toEqual({ ar: 'uuid-new', en: null });
      put.flush({ data: projectDetailDto(7) });
      await retry;

      // The old file is not in any draft anymore, so its ticket was dropped, not kept around.
      const back = firstValueFrom(service.save(original));
      const again = await expectRequest(MEDIA);
      expect(fileName(again)).toBe('old.png');
      again.flush({ data: fileDto({ uuid: 'uuid-old-2' }) });
      (await expectRequest(`${LIST}/7`)).flush({ data: projectDetailDto(7) });
      await back;
    });

    it('uses a ticket once: after a successful save the same blob is uploaded afresh', async () => {
      const draft = draftWith({ ar: blob('blob:https://local/cover', 'cover.png'), en: empty });

      const saved = firstValueFrom(service.save(draft));
      (await expectRequest(MEDIA)).flush({ data: fileDto({ uuid: 'uuid-1' }) });
      (await expectRequest(`${LIST}/7`)).flush({ data: projectDetailDto(7) });
      await saved;

      const again = firstValueFrom(service.save(draft));
      const upload = await expectRequest(MEDIA);
      upload.flush({ data: fileDto({ uuid: 'uuid-2' }) });
      const put = await expectRequest(`${LIST}/7`);
      expect(put.request.body.cover).toEqual({ ar: 'uuid-2', en: null });
      put.flush({ data: projectDetailDto(7) });
      await again;
    });

    it('reuses the ticket without reading the blob again, while it is younger than 23 hours', async () => {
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
      put.flush({ data: projectDetailDto(7) });
      await retry;
    });

    it('uploads the file again once its ticket is older than 23 hours', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      const draft = draftWith({ ar: blob('blob:https://local/cover', 'cover.png'), en: empty });
      await failedSaveWithUpload(draft, 'uuid-stale');

      vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000);
      const retry = firstValueFrom(service.save(draft));
      const upload = await expectRequest(MEDIA);
      upload.flush({ data: fileDto({ uuid: 'uuid-fresh' }) });
      const put = await expectRequest(`${LIST}/7`);
      expect(put.request.body.cover).toEqual({ ar: 'uuid-fresh', en: null });
      put.flush({ data: projectDetailDto(7) });
      await retry;
    });

    it('drops the tickets of a draft that is no longer saved when another project is saved', async () => {
      const draftA = draftWith({ ar: blob('blob:https://local/a', 'a.png'), en: empty });
      await failedSaveWithUpload(draftA, 'uuid-a');

      const draftB = { ...draftWith({ ar: empty, en: empty }), id: '8' };
      const savedB = firstValueFrom(service.save(draftB));
      (await expectRequest(`${LIST}/8`)).flush({ data: projectDetailDto(8) });
      await savedB;

      const retryA = firstValueFrom(service.save(draftA));
      const upload = await expectRequest(MEDIA);
      expect(fileName(upload)).toBe('a.png');
      upload.flush({ data: fileDto({ uuid: 'uuid-a-2' }) });
      (await expectRequest(`${LIST}/7`)).flush({ data: projectDetailDto(7) });
      await retryA;
    });
  });

  it('sets featured through PATCH /feature', async () => {
    const featured = firstValueFrom(service.setFeatured('7', true));
    const on = await expectRequest(`${LIST}/7/feature`);
    expect(on.request.method).toBe('PATCH');
    expect(on.request.body).toEqual({ is_featured: true });
    on.flush({ data: projectDetailDto(7, { is_featured: true }) });
    expect((await featured).featured).toBe(true);

    const cleared = firstValueFrom(service.setFeatured('7', false));
    const off = await expectRequest(`${LIST}/7/feature`);
    expect(off.request.method).toBe('PATCH');
    expect(off.request.body).toEqual({ is_featured: false });
    off.flush({ data: projectDetailDto(7, { is_featured: false }) });
    expect((await cleared).featured).toBe(false);
  });

  it('publishes through the status endpoint', async () => {
    const result = firstValueFrom(service.setPublished('7', false));
    const req = await expectRequest(`${LIST}/7/status`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ status: 'draft' });
    req.flush({ data: projectDetailDto(7, { status: 'draft' }) });
    expect((await result).published).toBe(false);
  });

  it('removes a project', async () => {
    const remove = firstValueFrom(service.remove('7'));
    http.expectOne(`${LIST}/7`).flush('');
    await remove;
  });

  it('loads catalog visibility from the projects page', async () => {
    const result = firstValueFrom(service.loadCatalogVisibility());
    const req = await expectRequest(PAGE);
    req.flush({
      data: projectsPageDto({ sections: { stats_visible: true, projects_visible: true } }),
    });
    expect(await result).toBe(true);
    expect(service.catalogVisible()).toBe(true);
  });

  it('toggles catalog via projects_visible sections patch', () => {
    service.catalogVisible.set(true);
    service.toggleCatalog();
    expect(service.catalogVisible()).toBe(false);
    const req = http.expectOne(`${PAGE}/sections`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ projects_visible: false });
    req.flush({
      data: projectsPageDto({ sections: { stats_visible: false, projects_visible: false } }),
    });
  });
});
