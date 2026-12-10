import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
} from '@angular/core';

import { AuthService } from '../../../../core/auth/auth.service';
import type { AppLanguage } from '../../../../core/i18n/language';
import { LanguageService } from '../../../../core/services/language.service';
import {
  ICON_LIBRARY_IDS,
  iconLibrarySrc,
} from '../../../../shared/components/product-upload/icon-library';
import {
  readLocale,
  readMedia,
  type LocaleText,
  type LocalizedMedia,
  type Product,
  type ProductImage,
} from '../../models/product.model';
import type { ProductDetailRemoveEvent } from '../../pages/product-detail/product-detail.types';
import { AppImage } from '../../../../shared/components/app-image/app-image';

const PI_ICON_CLASS = /^pi-[a-z0-9-]+$/;

@Component({
  selector: 'app-product-detail-info',
  imports: [AppImage],
  templateUrl: './product-detail-info.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductDetailInfo {
  private readonly auth = inject(AuthService);
  readonly lang = inject(LanguageService);

  readonly product = input.required<Product>();
  readonly locale = input.required<AppLanguage>();

  readonly statIndex = model(0);
  readonly removeItem = output<ProductDetailRemoveEvent>();
  readonly copyCode = output<string>();

  readonly canUpdate = computed(() => {
    const session = this.auth.session();
    return !!session?.profileLoaded && this.auth.hasPermission('products.update');
  });

  protected text(value: LocaleText): string {
    return readLocale(value, this.locale());
  }

  protected media(image: LocalizedMedia): ProductImage {
    return readMedia(image, this.locale());
  }

  protected featureArt(url: string): { icon: string; image: string } {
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
