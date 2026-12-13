import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { Tooltip } from 'primeng/tooltip';

import { AppButton } from '../../../../shared/components/app-button/app-button';
import { serviceIconClass } from '../../utils/service-visual';
import { AppImage } from '../../../../shared/components/app-image/app-image';

@Component({
  selector: 'app-service-card',
  imports: [AppImage, FormsModule, ToggleSwitch, AppButton, Tooltip],
  templateUrl: './service-card.html',
  styleUrl: './service-card.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ServiceCard {
  readonly icon = input('');
  readonly iconUrl = input('');
  readonly title = input.required<string>();
  readonly description = input('');

  protected readonly descriptionText = computed(() => this.description() ?? '');
  protected readonly descriptionTruncated = computed(
    () => Array.from(this.descriptionText().trim()).length > 42,
  );
  protected readonly shownDescription = computed(() => {
    const text = this.descriptionText();
    return this.descriptionTruncated() ? `${Array.from(text.trim()).slice(0, 42).join('')}...` : text;
  });
  readonly published = input(false);
  readonly toggleLabel = input('');
  readonly editLabel = input('');
  readonly deleteLabel = input('');

  readonly showEdit = input(true);

  readonly showDelete = input(true);

  readonly showPublish = input(true);

  readonly publishedChange = output<boolean>();
  readonly editRequested = output<void>();
  readonly deleteRequested = output<void>();

  readonly openRequested = output<void>();

  protected readonly mediaIcon = computed(() => this.iconUrl().trim());

  protected readonly iconClass = computed(() => {
    if (this.mediaIcon()) {
      return '';
    }
    return serviceIconClass(this.icon());
  });

  protected openFromCard(event: Event): void {
    const target = event.target;
    if (target instanceof Element && target.closest('button, .p-toggleswitch, input')) {
      return;
    }
    this.openRequested.emit();
  }
}
