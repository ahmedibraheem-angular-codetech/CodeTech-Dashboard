import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';

import type { AppLanguage } from '../../../core/i18n/language';
import { FieldError } from '../field-error/field-error';
import { ProductUpload } from '../product-upload/product-upload';

@Component({
  selector: 'app-feature-card',
  imports: [InputText, Textarea, ProductUpload, FieldError],
  templateUrl: './feature-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
})
export class FeatureCard {
  readonly label = input.required<string>();
  readonly title = input('');
  readonly titleLabel = input.required<string>();
  readonly titlePlaceholder = input('');
  readonly titleIcon = input('');
  readonly titleError = input('');
  readonly body = input('');
  readonly bodyLabel = input.required<string>();
  readonly bodyPlaceholder = input('');
  readonly bodyError = input('');

  readonly invalid = input(false);
  readonly bodyRows = input(3);
  readonly iconLabel = input.required<string>();
  readonly imageName = input('');
  readonly imageUrl = input('');
  readonly imageError = input('');
  readonly locale = input<AppLanguage | null>(null);

  readonly uploadKeyPrefix = input('product');

  readonly clearable = input(true);

  readonly actions = input(true);
  readonly showIcon = input(true);
  /** Image-only cards (Figma tool tabs) hide the title and body fields. */
  readonly showFields = input(true);
  readonly removeDisabled = input(false);
  readonly removeLabel = input('');
  readonly removeIcon = input('pi-trash');

  readonly active = input(true);

  readonly titleChange = output<Event>();
  readonly bodyChange = output<Event>();
  readonly imageChange = output<{ name: string; url: string }>();
  readonly imageCleared = output<void>();
  readonly removed = output<void>();
  readonly selected = output<void>();
}
