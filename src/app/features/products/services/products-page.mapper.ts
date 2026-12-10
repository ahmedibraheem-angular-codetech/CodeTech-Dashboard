import type { FileObject } from '../../../core/http/api.model';
import type { AppLanguage } from '../../../core/i18n/language';
import type {
  ProductsPageDto,
  ProductsPageFeatureDto,
  ProductsPageFeatureIconDto,
  ProductsPageFeatureWriteDto,
  ProductsPageMediaRef,
  ProductsPageSectorDto,
  ProductsPageSectorWriteDto,
} from '../models/products-page.api';
import {
  emptyProductImage,
  localeText,
  type LocaleText,
  type ProductImage,
} from '../models/product.model';
import type {
  ProductsPageContent,
  ProductsPageFeature,
  ProductsPageSector,
} from '../models/products-page.model';
import { mapProductMedia } from './product.mapper';

function locale(value: { ar: string | null; en: string | null } | null | undefined): LocaleText {
  return localeText(
    typeof value?.ar === 'string' ? value.ar : '',
    typeof value?.en === 'string' ? value.en : '',
  );
}

export function mapProductsPage(dto: ProductsPageDto): ProductsPageContent {
  return {
    featuresEnabled: !!dto.sections?.why_visible,
    sectorsEnabled: !!dto.sections?.sectors_visible,
    productsVisible: !!dto.sections?.products_visible,
    features: (dto.features ?? []).map(mapFeature),
    sectors: (dto.sectors ?? []).map(mapSector),
  };
}

function mediaUuid(value: ProductsPageMediaRef): string | null {
  if (typeof value.uuid === 'string' && value.uuid) {
    return value.uuid;
  }
  if (value.id !== null && value.id !== undefined && String(value.id) !== '') {
    return String(value.id);
  }
  return null;
}

function mapFeatureIcon(value: ProductsPageMediaRef | null | undefined): ProductImage {
  const url = typeof value?.url === 'string' ? value.url : '';
  if (!url) {
    return emptyProductImage();
  }
  const preview = typeof value?.preview_url === 'string' ? value.preview_url : '';
  return {
    imageUuid: value ? mediaUuid(value) : null,
    imageUrl: url,
    previewUrl: preview || url,
    imageName: value?.file_name || value?.name || 'file',
  };
}

function mapLocalizedFeatureIcon(
  value: ProductsPageFeatureIconDto | ProductsPageMediaRef | FileObject | null | undefined,
): Record<AppLanguage, ProductImage> {
  if (!value || typeof value !== 'object') {
    return { ar: emptyProductImage(), en: emptyProductImage() };
  }
  if ('url' in value) {
    return { ar: mapFeatureIcon(value as ProductsPageMediaRef), en: emptyProductImage() };
  }
  const localized = value as ProductsPageFeatureIconDto;
  return { ar: mapFeatureIcon(localized.ar ?? null), en: mapFeatureIcon(localized.en ?? null) };
}

function mapFeature(dto: ProductsPageFeatureDto): ProductsPageFeature {
  return {
    id: String(dto.id),
    title: locale(dto.title),
    body: locale(dto.description),
    icon: '',
    image: mapLocalizedFeatureIcon(dto.icon),
  };
}

function mapSector(dto: ProductsPageSectorDto): ProductsPageSector {
  const ar = mapProductMedia(dto.image?.ar ?? null);
  const en = mapProductMedia(dto.image?.en ?? null);
  return {
    id: String(dto.id),
    title: localeText(),
    image: { ar, en },
  };
}

export function toProductsPageFeatureWrite(
  feature: ProductsPageFeature,
): ProductsPageFeatureWriteDto {
  const body: ProductsPageFeatureWriteDto = {
    title: { ar: feature.title.ar.trim(), en: feature.title.en.trim() },
    description: { ar: feature.body.ar.trim(), en: feature.body.en.trim() },
  };
  const ar = feature.image.ar;
  const en = feature.image.en;
  const pendingUpload = (ar.imageUrl && !ar.imageUuid) || (en.imageUrl && !en.imageUuid);
  if (pendingUpload) {
    return body;
  }
  if (!ar.imageUrl && !en.imageUrl) {
    body.icon = null;
    return body;
  }
  body.icon = { ar: ar.imageUuid ?? null, en: en.imageUuid ?? null };
  return body;
}

export function toProductsPageSectorWrite(sector: ProductsPageSector): ProductsPageSectorWriteDto {
  return {
    image: {
      ar: sector.image.ar.imageUuid ?? null,
      en: sector.image.en.imageUuid ?? null,
    },
  };
}
