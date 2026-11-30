import { ChangeDetectionStrategy, Component, signal } from '@angular/core';

import { FeatureCard } from '../../../../../shared/components/feature-card/feature-card';
import { FieldError } from '../../../../../shared/components/field-error/field-error';
import { ProductUpload } from '../../../../../shared/components/product-upload/product-upload';
import { EditorStep, PRODUCT_EDITOR_STEP_HOST } from './editor-step';

@Component({
  selector: 'app-sectors-step',
  imports: [ProductUpload, FeatureCard, FieldError],
  templateUrl: './sectors-step.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: PRODUCT_EDITOR_STEP_HOST,
})
export class SectorsStep extends EditorStep {
  readonly sectorTab = signal(0);

  selectSector(index: number): void {
    this.sectorTab.set(index);
  }

  addSector(): void {
    this.editor.addSector();
    this.sectorTab.set(this.editor.draft().sectors.length - 1);
  }

  removeSector(index: number): void {
    this.editor.removeSector(index);
    const length = this.editor.draft().sectors.length;
    this.sectorTab.update((current) => {
      const next = current === index ? index - 1 : current > index ? current - 1 : current;
      return Math.max(0, Math.min(next, length - 1));
    });
  }
}
