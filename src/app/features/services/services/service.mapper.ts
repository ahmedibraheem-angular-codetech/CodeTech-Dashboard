import type { FileObject } from '../../../core/http/api.model';
import { previewOf } from '../../../core/http/media';
import type {
  ServiceDetailDto,
  ServiceFaqWriteDto,
  ServiceFeatureWriteDto,
  ServiceLinkedProjectDto,
  ServiceListDto,
  ServiceLocaleDto,
  ServiceNeedWriteDto,
  ServiceSectorWriteDto,
  ServiceSolutionWriteDto,
  ServiceStageWriteDto,
  ServiceWriteDto,
} from '../models/service.api';
import {
  emptyLocalizedMedia,
  emptyServiceImage,
  localeText,
  type LocaleText,
  type LocalizedMedia,
  type Service,
  type ServiceFaq,
  type ServiceImage,
  type ServiceLinkedProject,
  type ServicePoint,
  type ServiceSector,
  type ServiceWhyItem,
} from '../models/service.model';
import { filledLocale } from '../utils/service-locale';

function locale(value: ServiceLocaleDto | null | undefined): LocaleText {
  return localeText(
    typeof value?.ar === 'string' ? value.ar : '',
    typeof value?.en === 'string' ? value.en : '',
  );
}

function serverId(id: string): number | undefined {
  return /^\d+$/.test(id) ? Number(id) : undefined;
}

interface LocalizedFileInput {
  ar?: FileObject | null;
  en?: FileObject | null;
}

function localizedFiles(value: FileObject | LocalizedFileInput | null | undefined): {
  ar: FileObject | null;
  en: FileObject | null;
} {
  if (!value || typeof value !== 'object') {
    return { ar: null, en: null };
  }
  if ('uuid' in value) {
    return { ar: value, en: null };
  }
  return { ar: value.ar ?? null, en: value.en ?? null };
}

function mapLocalizedServiceMedia(
  value: FileObject | LocalizedFileInput | null | undefined,
): LocalizedMedia {
  const files = localizedFiles(value);
  return { ar: mapServiceMedia(files.ar), en: mapServiceMedia(files.en) };
}

export function mapServiceMedia(file: FileObject | null | undefined): ServiceImage {
  if (!file || typeof file.uuid !== 'string' || typeof file.url !== 'string') {
    return emptyServiceImage();
  }
  return {
    imageUuid: file.uuid,
    imageUrl: file.url,
    previewUrl: previewOf(file),
    imageName: file.file_name || file.name || 'file',
  };
}

function sharedMedia(file: FileObject | null | undefined): LocalizedMedia {
  const media = mapServiceMedia(file);
  return { ar: media, en: { ...media } };
}

function mapWhyItem(dto: ServiceDetailDto['needs'][number]): ServiceWhyItem {
  return {
    id: String(dto.id),
    title: locale(dto.title),
    image: sharedMedia(dto.icon),
  };
}

function mapPoint(
  dto: {
    id: number;
    title: ServiceLocaleDto;
    short_description: ServiceLocaleDto;
  } & ({ icon: FileObject | null } | { image: FileObject | null }),
): ServicePoint {
  return {
    id: String(dto.id),
    title: locale(dto.title),
    body: locale(dto.short_description),
    image: sharedMedia('icon' in dto ? dto.icon : dto.image),
  };
}

function mapSector(dto: ServiceDetailDto['sectors'][number]): ServiceSector {
  return {
    id: String(dto.id),
    image: {
      ar: mapServiceMedia(dto.image?.ar ?? null),
      en: mapServiceMedia(dto.image?.en ?? null),
    },
  };
}

function sectorHasMedia(item: ServiceSector): boolean {
  return !!(item.image.ar.imageUrl || item.image.en.imageUrl);
}

function hasMedia(image: LocalizedMedia): boolean {
  return !!(image.ar.imageUrl || image.en.imageUrl);
}

function mapFaq(dto: ServiceDetailDto['faqs'][number]): ServiceFaq {
  return {
    id: String(dto.id),
    question: locale(dto.question),
    answer: locale(dto.answer),
  };
}

export function mapLinkedProject(dto: ServiceLinkedProjectDto): ServiceLinkedProject {
  const cover = mapServiceMedia(dto.cover);
  return {
    id: String(dto.id),
    title: locale(dto.title),
    description: locale(dto.description),
    coverUrl: cover.imageUrl,
    published: dto.status === 'published',
    visible: !!dto.is_visible,
  };
}

function mapCore(
  dto: ServiceListDto,
): Pick<
  Service,
  | 'id'
  | 'code'
  | 'icon'
  | 'iconUrl'
  | 'iconPreviewUrl'
  | 'iconUuid'
  | 'published'
  | 'name'
  | 'description'
> {
  const icon = mapServiceMedia(
    localizedFiles(dto.icon as FileObject | LocalizedFileInput | null).ar,
  );
  return {
    id: String(dto.id),
    code: dto.code || String(dto.id).padStart(5, '0'),
    icon: '',
    iconUrl: icon.imageUrl,
    iconPreviewUrl: icon.previewUrl || icon.imageUrl,
    iconUuid: icon.imageUuid ?? null,
    published: dto.status === 'published',
    name: locale(dto.name),
    description: locale(dto.description),
  };
}

export function mapServiceListItem(dto: ServiceListDto): Service {
  return {
    ...mapCore(dto),
    whyImage: { title: localeText(), image: emptyLocalizedMedia() },
    whyItems: [],
    solutions: [],
    stages: [],
    features: [],
    projectIds: [],
    linkedProjects: [],
    sectors: [],
    faqs: [],
  };
}

export function mapServiceDetail(dto: ServiceDetailDto): Service {
  const linked = Array.isArray(dto.projects) ? dto.projects.map(mapLinkedProject) : [];
  return {
    ...mapCore(dto),
    whyImage: {
      title: locale(dto.why_image_text),
      image: mapLocalizedServiceMedia(dto.why_image),
    },
    whyItems: Array.isArray(dto.needs) ? dto.needs.map(mapWhyItem) : [],
    solutions: Array.isArray(dto.solutions) ? dto.solutions.map(mapPoint) : [],
    stages: Array.isArray(dto.stages) ? dto.stages.map(mapPoint) : [],
    features: Array.isArray(dto.features) ? dto.features.map(mapPoint) : [],
    projectIds: linked.map((item) => item.id),
    linkedProjects: linked,
    sectors: Array.isArray(dto.sectors) ? dto.sectors.map(mapSector) : [],
    faqs: Array.isArray(dto.faqs) ? dto.faqs.map(mapFaq) : [],
  };
}

function withOptionalId<T extends object>(id: string, body: T): T & { id?: number } {
  const numeric = serverId(id);
  return numeric === undefined ? body : { ...body, id: numeric };
}

function ticket(image: ServiceImage, clearEmpty: boolean): string | null | undefined {
  const url = image.imageUrl ?? '';
  if (!url) {
    return clearEmpty ? null : undefined;
  }
  if (url.startsWith('icon:')) {
    return undefined;
  }
  if (image.imageUuid) {
    return image.imageUuid;
  }
  return undefined;
}

function sharedTicket(image: LocalizedMedia, clearEmpty: boolean): string | null | undefined {
  if (image.ar.imageUrl) {
    return ticket(image.ar, clearEmpty);
  }
  if (image.en.imageUrl) {
    return ticket(image.en, clearEmpty);
  }
  return clearEmpty ? null : undefined;
}

function applyTicket(
  target: Record<string, unknown>,
  key: string,
  value: string | null | undefined,
): void {
  if (value !== undefined) {
    target[key] = value;
  }
}

export function toServiceWrite(service: Service): ServiceWriteDto {
  const body: ServiceWriteDto = {
    status: service.published ? 'published' : 'draft',
    name: {
      ar: service.name.ar.trim(),
      en: service.name.en.trim(),
    },
    description: {
      ar: service.description.ar.trim(),
      en: service.description.en.trim(),
    },
    why_image_text: {
      ar: service.whyImage.title.ar.trim(),
      en: service.whyImage.title.en.trim(),
    },
  };

  applyTicket(
    body as unknown as Record<string, unknown>,
    'icon',
    ticket(
      {
        imageUrl: service.iconUrl,
        imageName: '',
        imageUuid: service.iconUuid,
      },
      !!service.iconUuid,
    ),
  );
  const whyAr = ticket(service.whyImage.image.ar, true);
  const whyEn = ticket(service.whyImage.image.en, true);
  const whyImage: { ar?: string | null; en?: string | null } = {};
  if (whyAr !== undefined) {
    whyImage.ar = whyAr;
  }
  if (whyEn !== undefined) {
    whyImage.en = whyEn;
  }
  if (Object.keys(whyImage).length) {
    body.why_image = whyImage;
  }

  body.needs = service.whyItems
    .filter((item) => filledLocale(item.title) || hasMedia(item.image))
    .map((item): ServiceNeedWriteDto => {
      const row: ServiceNeedWriteDto = withOptionalId(item.id, {
        title: { ar: item.title.ar.trim(), en: item.title.en.trim() },
      });
      applyTicket(
        row as unknown as Record<string, unknown>,
        'icon',
        sharedTicket(item.image, true),
      );
      return row;
    });

  body.solutions = service.solutions
    .filter((item) => filledLocale(item.title) || filledLocale(item.body) || hasMedia(item.image))
    .map((item): ServiceSolutionWriteDto => {
      const row: ServiceSolutionWriteDto = withOptionalId(item.id, {
        title: { ar: item.title.ar.trim(), en: item.title.en.trim() },
        short_description: { ar: item.body.ar.trim(), en: item.body.en.trim() },
      });
      applyTicket(
        row as unknown as Record<string, unknown>,
        'icon',
        sharedTicket(item.image, true),
      );
      return row;
    });

  body.stages = service.stages
    .filter((item) => filledLocale(item.title) || filledLocale(item.body) || hasMedia(item.image))
    .map((item): ServiceStageWriteDto => {
      const row: ServiceStageWriteDto = withOptionalId(item.id, {
        title: { ar: item.title.ar.trim(), en: item.title.en.trim() },
        short_description: { ar: item.body.ar.trim(), en: item.body.en.trim() },
      });
      applyTicket(
        row as unknown as Record<string, unknown>,
        'image',
        sharedTicket(item.image, true),
      );
      return row;
    });

  body.features = service.features
    .filter((item) => filledLocale(item.title) || filledLocale(item.body) || hasMedia(item.image))
    .map((item): ServiceFeatureWriteDto => {
      const row: ServiceFeatureWriteDto = withOptionalId(item.id, {
        title: { ar: item.title.ar.trim(), en: item.title.en.trim() },
        short_description: { ar: item.body.ar.trim(), en: item.body.en.trim() },
      });
      applyTicket(
        row as unknown as Record<string, unknown>,
        'image',
        sharedTicket(item.image, true),
      );
      return row;
    });

  body.sectors = service.sectors.filter(sectorHasMedia).map((item): ServiceSectorWriteDto => {
    const ar = ticket(item.image.ar, true);
    const en = ticket(item.image.en, true);
    return withOptionalId(item.id, {
      image: {
        ar: ar === undefined ? null : ar,
        en: en === undefined ? null : en,
      },
    });
  });

  body.faqs = service.faqs
    .filter((item) => filledLocale(item.question) || filledLocale(item.answer))
    .map((item): ServiceFaqWriteDto =>
      withOptionalId(item.id, {
        question: { ar: item.question.ar.trim(), en: item.question.en.trim() },
        answer: { ar: item.answer.ar.trim(), en: item.answer.en.trim() },
      }),
    );

  body.projects = service.projectIds
    .map((id) => serverId(id))
    .filter((id): id is number => id !== undefined)
    .map((id) => ({ id, is_visible: true }));

  return body;
}

export function isUploadUrl(url: string): boolean {
  return url.startsWith('blob:');
}
