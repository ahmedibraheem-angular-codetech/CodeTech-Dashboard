import { ChangeDetectionStrategy, Component, inject, input, model } from '@angular/core';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';

import type { AppLanguage } from '../../../../core/i18n/language';
import { LanguageService } from '../../../../core/services/language.service';
import { LocaleSwitch } from '../../../../shared/components/locale-switch/locale-switch';
import { ProductUpload } from '../../../../shared/components/product-upload/product-upload';
import {
  emptyProductImage,
  readLocale,
  type LocaleText,
  type ProductImage,
} from '../../models/product.model';
import type { ProductsPageFeature, ProductsPageSector } from '../../models/products-page.model';

export type ProductsPageEditorKind = 'feature' | 'sector';

@Component({
  selector: 'app-products-page-editor-form',
  imports: [LocaleSwitch, ProductUpload, IconField, InputIcon, InputText, Textarea],
  templateUrl: './products-page-editor-form.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductsPageEditorForm {
  readonly lang = inject(LanguageService);

  readonly kind = input.required<ProductsPageEditorKind>();
  readonly locale = model.required<AppLanguage>();
  readonly feature = model.required<ProductsPageFeature>();
  readonly sector = model.required<ProductsPageSector>();

  protected text(value: LocaleText): string {
    return readLocale(value, this.locale());
  }

  protected copy(key: string): string {
    return this.lang.lookup(key, this.locale()) ?? key;
  }

  protected setFeatureText(field: 'title' | 'body', event: Event): void {
    const value = this.read(event);
    if (value === undefined) {
      return;
    }
    const language = this.locale();
    this.feature.update((current) => ({
      ...current,
      [field]: { ...current[field], [language]: value } satisfies LocaleText,
    }));
  }

  protected setFeatureImage(language: AppLanguage, file: { name: string; url: string }): void {
    this.feature.update((current) => ({
      ...current,
      image: this.withImage(current.image, language, file),
    }));
  }

  protected clearFeatureImage(language: AppLanguage): void {
    this.feature.update((current) => ({
      ...current,
      image: {
        ...current.image,
        [language]: emptyProductImage(),
      },
    }));
  }

  protected setSectorImage(file: { name: string; url: string }): void {
    const language = this.locale();
    this.sector.update((current) => ({
      ...current,
      image: this.withImage(current.image, language, file),
    }));
  }

  private withImage(
    image: Record<AppLanguage, ProductImage>,
    language: AppLanguage,
    file: { name: string; url: string },
  ): Record<AppLanguage, ProductImage> {
    return {
      ...image,
      [language]: {
        ...image[language],
        imageName: file.name,
        imageUrl: file.url,
        imageUuid: null,
      },
    };
  }

  private read(event: Event): string | undefined {
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
      return target.value;
    }
    return undefined;
  }
}
