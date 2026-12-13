import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Tooltip } from 'primeng/tooltip';

@Component({
  selector: 'app-truncated-text',
  imports: [Tooltip],
  template: `<span [pTooltip]="text()" [tooltipDisabled]="!truncated()">{{ shown() }}</span>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TruncatedText {
  readonly text = input('');
  readonly limit = input(42);

  private readonly characters = computed(() => Array.from((this.text() ?? '').trim()));
  protected readonly truncated = computed(() => this.characters().length > this.limit());
  protected readonly shown = computed(() =>
    this.truncated()
      ? `${this.characters().slice(0, this.limit()).join('')}...`
      : (this.text() ?? ''),
  );
}
