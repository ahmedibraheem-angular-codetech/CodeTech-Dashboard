import {
  blankProject,
  localeText,
  projectGalleryImage,
  projectIdentityButton,
  projectPoint,
} from '../models/project.model';
import { fileDto, projectDetailDto, projectListDto } from '../testing/projects.memory';
import {
  isUploadUrl,
  mapProjectDetail,
  mapProjectListItem,
  toProjectWrite,
} from './project.mapper';

describe('project.mapper', () => {
  it('maps list items without inventing nested detail data', () => {
    const item = mapProjectListItem(
      projectListDto(7, {
        status: 'draft',
        tags: [
          {
            id: 11,
            title: { ar: 'وسم', en: 'Tag' },
            short_description: { ar: 'سطر', en: 'Line' },
            icon: fileDto({ uuid: 'tag-1' }),
          },
        ],
      }),
    );
    expect(item.published).toBe(false);
    expect(item.featured).toBe(false);
    expect(item.id).toBe('7');
    expect(item.code).toBe('PRJ-00007');
    expect(item.cover.ar.imageUuid).toBe('cover-7');
    expect(item.categories[0]?.image.ar.imageUuid).toBe('tag-1');
    expect(item.aboutCards).toEqual([]);
    expect(item.identityButtons).toEqual([]);
  });

  it('maps detail fields, pads identity images to four slots, and joins SEO keywords', () => {
    const detail = mapProjectDetail(
      projectDetailDto(7, {
        overview_cards: [
          {
            id: 21,
            subject: { ar: 'موضوع', en: 'Subject' },
            title: { ar: '', en: '' },
            description: { ar: 'نبذة', en: 'Overview' },
            background: fileDto({ uuid: 'bg-1' }),
          },
        ],
        identity_items: [
          {
            id: 91,
            title: { ar: 'هوية', en: 'Identity' },
            short_description: { ar: 'وصف', en: 'Body' },
            images: [{ id: 911, image: fileDto({ uuid: 'id-1' }) }],
          },
        ],
        meta_keywords: { ar: ['أ', 'ب'], en: ['a', 'b'] },
      }),
    );

    expect(detail.featured).toBe(false);
    expect(detail.aboutCards[0]?.title).toEqual({ ar: 'موضوع', en: 'Subject' });
    expect(detail.results[0]?.body).toEqual({ ar: '10+', en: '10+' });
    expect(detail.solutionsImage.title).toEqual({ ar: 'صورة الحلول', en: 'Solutions image' });
    expect(detail.solutionsImage.body).toEqual({ ar: 'وصف', en: 'Caption' });
    expect(detail.identityButtons[0]?.images).toHaveLength(4);
    expect(detail.identityButtons[0]?.images[0]?.image.ar.imageUuid).toBe('id-1');
    expect(detail.seo.keywords).toEqual({ ar: 'أ, ب', en: 'a, b' });
    expect(detail.seo.slug).toEqual({ ar: 'project-7', en: 'project-7' });
  });

  it('maps is_featured from list and detail payloads', () => {
    expect(mapProjectListItem(projectListDto(7, { is_featured: true })).featured).toBe(true);
    expect(mapProjectDetail(projectDetailDto(7, { is_featured: true })).featured).toBe(true);
    expect(mapProjectDetail(projectDetailDto(8, { is_featured: false })).featured).toBe(false);
  });

  it('writes about cards with subject=title and results value from body', () => {
    const body = toProjectWrite({
      ...blankProject(),
      id: '7',
      name: localeText('مشروع', 'Project'),
      summary: localeText('وصف', 'Desc'),
      aboutCards: [
        {
          ...projectPoint(localeText('عنوان', 'Title'), localeText('نص', 'Body')),
          id: '21',
          image: {
            ar: { imageUuid: 'bg-1', imageUrl: 'https://cdn.test/bg.png', imageName: 'bg.png' },
            en: { imageUuid: null, imageUrl: '', imageName: '' },
          },
        },
      ],
      results: [
        {
          ...projectPoint(localeText('نتيجة', 'Result'), localeText('10+', '10+')),
          id: '81',
          image: {
            ar: { imageUuid: null, imageUrl: '', imageName: '' },
            en: { imageUuid: null, imageUrl: '', imageName: '' },
          },
        },
      ],
      categories: [],
      challenges: [],
      tools: [],
      solutions: [],
      gallery: [],
      features: [],
      identityButtons: [],
    });

    expect(body.overview_cards?.[0]).toEqual(
      expect.objectContaining({
        id: 21,
        subject: { ar: 'عنوان', en: 'Title' },
        title: { ar: 'عنوان', en: 'Title' },
        description: { ar: 'نص', en: 'Body' },
        background: 'bg-1',
      }),
    );
    expect(body.results?.[0]).toEqual(
      expect.objectContaining({
        id: 81,
        title: { ar: 'نتيجة', en: 'Result' },
        value: { ar: '10+', en: '10+' },
        icon: null,
      }),
    );
  });

  it('omits empty trailing identity image slots without id on write', () => {
    const button = projectIdentityButton(localeText('هوية', 'Identity'), localeText('وصف', 'Body'));
    button.id = '91';
    button.images = [
      {
        ...projectGalleryImage(),
        id: '911',
        image: {
          ar: { imageUuid: 'id-1', imageUrl: 'https://cdn/x', imageName: 'x' },
          en: { imageUuid: null, imageUrl: '', imageName: '' },
        },
      },
      projectGalleryImage(),
      projectGalleryImage(),
      projectGalleryImage(),
    ];
    const body = toProjectWrite({
      ...blankProject(),
      id: '7',
      name: localeText('مشروع', 'Project'),
      categories: [],
      aboutCards: [],
      challenges: [],
      tools: [],
      solutions: [],
      gallery: [],
      features: [],
      results: [],
      identityButtons: [button],
    });
    expect(body.identity_items?.[0]?.images).toHaveLength(1);
    expect(body.identity_items?.[0]?.images?.[0]).toEqual(
      expect.objectContaining({ id: 911, image: 'id-1' }),
    );
  });

  it('clears cover with null and omits icon: tickets', () => {
    const body = toProjectWrite({
      ...blankProject(),
      id: '7',
      name: localeText('مشروع', 'Project'),
      cover: {
        ar: { imageUrl: '', imageName: '', imageUuid: null },
        en: { imageUrl: '', imageName: '', imageUuid: null },
      },
      categories: [
        {
          ...projectPoint(localeText('وسم', 'Tag'), localeText()),
          id: '11',
          image: {
            ar: { imageUrl: 'icon:pi-tag', imageName: 'pi-tag', imageUuid: null },
            en: { imageUrl: '', imageName: '', imageUuid: null },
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
    });
    expect(body.cover).toEqual({ ar: null, en: null });
    expect(body.tags?.[0]).not.toHaveProperty('icon');
  });

  it('sends a shared point image picked in either language and clears an emptied one', () => {
    const empty = { imageUrl: '', imageName: '', imageUuid: null };
    const uploaded = { imageUrl: 'https://cdn.test/f.png', imageName: 'f.png', imageUuid: 'f-1' };
    const body = toProjectWrite({
      ...blankProject(),
      name: localeText('مشروع', 'Project'),
      challenges: [
        {
          ...projectPoint(localeText('تحدي', 'Challenge'), localeText()),
          id: '21',
          image: { ar: empty, en: uploaded },
        },
        {
          ...projectPoint(localeText('تحدي 2', 'Challenge 2'), localeText()),
          id: '22',
          image: { ar: empty, en: empty },
        },
      ],
    });
    expect(body.challenges?.[0]).toEqual(expect.objectContaining({ id: 21, image: 'f-1' }));
    expect(body.challenges?.[1]).toEqual(expect.objectContaining({ id: 22, image: null }));
  });

  it('detects blob upload urls only', () => {
    expect(isUploadUrl('blob:https://local/x')).toBe(true);
    expect(isUploadUrl('https://cdn.test/x')).toBe(false);
    expect(isUploadUrl('icon:pi-star')).toBe(false);
  });
});

describe('project.mapper per-language media', () => {
  const f = (uuid: string) => ({
    uuid,
    name: uuid,
    file_name: `${uuid}.png`,
    mime_type: 'image/png',
    size: 1,
    url: `https://cdn.test/${uuid}.png`,
  });

  it('reads {ar,en} cover and gallery images apart and writes each language', () => {
    const project = mapProjectDetail({
      ...projectDetailDto(7),
      cover: { ar: f('c-ar'), en: f('c-en') },
      gallery: [{ id: 5, image: { ar: f('g-ar'), en: null } }],
    } as never);
    expect(project.cover.ar.imageUuid).toBe('c-ar');
    expect(project.cover.en.imageUuid).toBe('c-en');
    expect(project.gallery[0]?.image.en.imageUrl).toBe('');
    const body = toProjectWrite(project);
    expect(body.cover).toEqual({ ar: 'c-ar', en: 'c-en' });
    expect(body.gallery?.[0]).toEqual({ id: 5, image: { ar: 'g-ar', en: null } });
  });

  it('sends the typed card subject, falling back to the title per locale', () => {
    const base = blankProject();
    const card = {
      ...base.aboutCards[0]!,
      title: localeText('عنوان', 'Title'),
      body: localeText('نص', 'Body'),
    };
    const typed = toProjectWrite({
      ...base,
      aboutCards: [{ ...card, subjectInput: localeText('موضوع', '') }],
    });
    expect(typed.overview_cards?.[0]?.subject).toEqual({ ar: 'موضوع', en: 'Title' });
    const untouched = toProjectWrite({ ...base, aboutCards: [card] });
    expect(untouched.overview_cards?.[0]?.subject).toEqual({ ar: 'عنوان', en: 'Title' });
  });

  it('keeps the subject loaded from the API on edit instead of replacing it with the title', () => {
    const project = mapProjectDetail(projectDetailDto(7));
    expect(project.aboutCards[0]?.subject).toEqual(localeText('موضوع', 'Subject'));
    const edited = {
      ...project,
      aboutCards: project.aboutCards.map((card) => ({
        ...card,
        title: localeText('عنوان جديد', 'New title'),
      })),
    };
    const body = toProjectWrite(edited);
    expect(body.overview_cards?.[0]).toEqual(
      expect.objectContaining({
        subject: { ar: 'موضوع', en: 'Subject' },
        title: { ar: 'عنوان جديد', en: 'New title' },
      }),
    );
  });

  it('sends an edited subject of a loaded card and falls back to the title only when it is cleared', () => {
    const project = mapProjectDetail(projectDetailDto(7));
    const card = project.aboutCards[0]!;
    const write = (subjectInput: ReturnType<typeof localeText>) =>
      toProjectWrite({ ...project, aboutCards: [{ ...card, subjectInput }] }).overview_cards?.[0]
        ?.subject;
    expect(write(localeText('موضوع معدل', 'Subject'))).toEqual({
      ar: 'موضوع معدل',
      en: 'Subject',
    });
    expect(write(localeText('موضوع', ''))).toEqual({
      ar: 'موضوع',
      en: 'Why this project',
    });
    expect(write(localeText('', ''))).toEqual({
      ar: 'لماذا هذا المشروع',
      en: 'Why this project',
    });
  });

  it('writes the single slug from the synced draft value and clears it with null', () => {
    const project = mapProjectDetail(projectDetailDto(7, { slug: 'old-slug' }));
    expect(project.seo.slug).toEqual(localeText('old-slug', 'old-slug'));
    const renamed = {
      ...project,
      seo: { ...project.seo, slug: localeText('new-slug', 'new-slug') },
    };
    expect(toProjectWrite(renamed).slug).toBe('new-slug');
    const cleared = { ...project, seo: { ...project.seo, slug: localeText('', '') } };
    expect(toProjectWrite(cleared).slug).toBeNull();
  });

  it('keeps the server download link for image downloads', () => {
    const project = mapProjectDetail(projectDetailDto(7));
    expect(project.gallery[0]?.image.ar.downloadUrl).toBe('https://cdn.test/download');
  });
});
