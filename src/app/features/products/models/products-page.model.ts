import type { AppLanguage } from '../../../core/i18n/language';
import type { LocaleText, ProductImage } from './product.model';
import { emptyProductImage, localeText, productId } from './product.model';

export interface ProductsPageFeature {
  id: string;
  title: LocaleText;
  body: LocaleText;
  icon: string;
  image: Record<AppLanguage, ProductImage>;
}

export interface ProductsPageSector {
  id: string;
  title: LocaleText;
  image: Record<AppLanguage, ProductImage>;
}

export interface ProductsPageContent {
  featuresEnabled: boolean;
  sectorsEnabled: boolean;
  productsVisible: boolean;
  features: ProductsPageFeature[];
  sectors: ProductsPageSector[];
}

export function productsPageFeature(
  title = localeText(),
  body = localeText(),
  icon = 'pi-star',
): ProductsPageFeature {
  return {
    id: productId('page-feature'),
    title,
    body,
    icon,
    image: { ar: emptyProductImage(), en: emptyProductImage() },
  };
}

export function productsPageSector(title = localeText()): ProductsPageSector {
  return {
    id: productId('page-sector'),
    title,
    image: { ar: emptyProductImage(), en: emptyProductImage() },
  };
}
