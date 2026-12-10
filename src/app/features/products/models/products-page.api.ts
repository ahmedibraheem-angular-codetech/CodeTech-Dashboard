import type { FileObject } from '../../../core/http/api.model';
import type { ProductLocaleDto } from './product.api';

export interface ProductsPageSectionsDto {
  why_visible: boolean;
  sectors_visible: boolean;
  products_visible: boolean;
}

export interface ProductsPageMediaRef {
  id?: string | number | null;
  uuid?: string | null;
  url?: string | null;
  preview_url?: string | null;
  file_name?: string | null;
  name?: string | null;
}

export interface ProductsPageFeatureIconDto {
  ar?: ProductsPageMediaRef | null;
  en?: ProductsPageMediaRef | null;
}

export interface ProductsPageFeatureDto {
  id: number;
  title: ProductLocaleDto;
  description: ProductLocaleDto;
  icon: ProductsPageFeatureIconDto | ProductsPageMediaRef | FileObject | null;
  sort_order?: number;
}

export interface ProductsPageSectorDto {
  id: number;
  image: { ar: FileObject | null; en: FileObject | null };
  sort_order?: number;
}

export interface ProductsPageDto {
  sections: ProductsPageSectionsDto;
  features: ProductsPageFeatureDto[];
  sectors: ProductsPageSectorDto[];
}

export interface ProductsPageSectionsWriteDto {
  why_visible?: boolean;
  sectors_visible?: boolean;
  products_visible?: boolean;
}

export interface ProductsPageFeatureIconWriteDto {
  ar: string | null;
  en: string | null;
}

export interface ProductsPageFeatureWriteDto {
  title: { ar: string; en?: string };
  description?: { ar: string; en?: string };
  icon?: ProductsPageFeatureIconWriteDto | null;
}

export interface ProductsPageSectorWriteDto {
  image: { ar: string | null; en?: string | null };
}
