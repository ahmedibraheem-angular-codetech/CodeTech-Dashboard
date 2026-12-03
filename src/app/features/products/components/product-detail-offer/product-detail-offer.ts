import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { AuthService } from '../../../../core/auth/auth.service';
import type { AppLanguage } from '../../../../core/i18n/language';
import { LanguageService } from '../../../../core/services/language.service';
import {
  ICON_LIBRARY_IDS,
  iconLibrarySrc,
} from '../../../../shared/components/product-upload/icon-library';
import { DetailPoints } from '../detail-points/detail-points';
import {
  readLocale,
  readMedia,
  type LocaleText,
  type LocalizedMedia,
  type Product,
  type ProductImage,
} from '../../models/product.model';
import type { ProductDetailRemoveEvent } from '../../pages/product-detail/product-detail.types';

const PI_ICON_CLASS = /^pi-[a-z0-9-]+$/;

@Component({
  selector: 'app-product-detail-offer',
  imports: [DetailPoints],
  templateUrl: './product-detail-offer.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductDetailOffer {
  private readonly auth = inject(AuthService);
  readonly lang = inject(LanguageService);

  readonly product = input.required<Product>();
  readonly locale = input.required<AppLanguage>();
  readonly removeItem = output<ProductDetailRemoveEvent>();
  readonly openEditor = output<void>();

  readonly canUpdate = computed(() => {
    const session = this.auth.session();
    return !!session?.profileLoaded && this.auth.hasPermission('products.update');
  });

  readonly canDelete = computed(() => {
    const session = this.auth.session();
    return !!session?.profileLoaded && this.auth.hasPermission('products.delete');
  });

  protected text(value: LocaleText): string {
    return readLocale(value, this.locale());
  }

  protected media(image: LocalizedMedia): ProductImage {
    return readMedia(image, this.locale());
  }

  /** Same icon: / library resolution as features and challenge points. */
  protected integrationArt(url: string): { icon: string; image: string } {
    if (!url) {
      return { icon: '', image: '' };
    }
    if (url.startsWith('icon:')) {
      const id = url.slice(5);
      if ((ICON_LIBRARY_IDS as readonly string[]).includes(id)) {
        return { icon: '', image: iconLibrarySrc(id) };
      }
      return { icon: PI_ICON_CLASS.test(id) ? `pi ${id}` : '', image: '' };
    }
    return { icon: '', image: url };
  }
}
