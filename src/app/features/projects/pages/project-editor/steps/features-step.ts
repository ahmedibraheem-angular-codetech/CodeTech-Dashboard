import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
} from '@angular/core';

import { FeatureCard } from '../../../../../shared/components/feature-card/feature-card';
import { EditorStep, PROJECT_EDITOR_STEP_HOST } from './editor-step';

@Component({
  selector: 'app-project-features-step',
  imports: [FeatureCard],
  templateUrl: './features-step.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: PROJECT_EDITOR_STEP_HOST,
})
export class FeaturesStep extends EditorStep {
  readonly uploadPrefix = 'project';

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly count = computed(() => this.editor.draft().features.length);
  private revealed = false;

  constructor() {
    super();
    // The tab strip scrolls sideways; keep the active tab visible when it changes or one is added.
    afterRenderEffect(() => {
      const index = this.tab('features', this.count());
      if (!this.revealed) {
        this.revealed = true;
        return;
      }
      this.host.nativeElement
        .querySelectorAll<HTMLElement>('.feature-card__tab')
        [index]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }
}
