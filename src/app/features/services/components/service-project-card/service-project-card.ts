import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  input,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ToggleSwitch } from 'primeng/toggleswitch';

@Component({
  selector: 'app-service-project-card',
  imports: [FormsModule, RouterLink, ToggleSwitch],
  templateUrl: './service-project-card.html',
  styleUrl: './service-project-card.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ServiceProjectCard {
  readonly title = input.required<string>();
  readonly summary = input('');
  readonly coverUrl = input('');
  readonly selected = input(false);
  readonly toggleLabel = input('');
  /**
   * Optional router link for the card body. When set, the cover, title and summary sit inside the
   * link while the switch stays outside it, so switching never navigates.
   */
  readonly link = input<string | readonly unknown[] | null>(null);

  readonly showToggle = input(true);

  readonly selectedChange = output<boolean>();
}
