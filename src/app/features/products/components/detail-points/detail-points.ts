import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import type { AppLanguage } from '../../../../core/i18n/language';
import {
  ICON_LIBRARY_IDS,
  iconLibrarySrc,
} from '../../../../shared/components/product-upload/icon-library';
import {
  readLocale,
  readMedia,
  type LocaleText,
  type LocalizedMedia,
  type ProductImage,
  type ProductMedia,
  type ProductPoint,
} from '../../models/product.model';

const PI_ICON_CLASS = /^pi-[a-z0-9-]+$/;

/** Points and media cards share title/body/image for detail grids. */
export type DetailPointItem = Pick<ProductPoint, 'id' | 'title' | 'body' | 'image'> | ProductMedia;

/** Visual variants — keep shared markup; style via scoped CSS class. */
export type DetailPointsVariant = 'default' | 'unitFeatures' | 'whyChoose';

@Component({
  selector: 'app-detail-points',
  templateUrl: './detail-points.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DetailPoints {
  readonly items = input.required<readonly DetailPointItem[]>();
  readonly locale = input.required<AppLanguage>();
  readonly fallback = input('pi-star');
  /** Tab 4 unit-features / Tab 6 why-choose only; other callers keep `default`. */
  readonly variant = input<DetailPointsVariant>('default');

  protected text(value: LocaleText): string {
    return readLocale(value, this.locale());
  }

  protected media(image: LocalizedMedia): ProductImage {
    return readMedia(image, this.locale());
  }

  /** Resolve `icon:` library tickets and Prime icons (same as product-detail-info features). */
  protected pointArt(url: string): { icon: string; image: string } {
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
