import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';

import { FeatureCard } from '../../../../../shared/components/feature-card/feature-card';
import { FieldError } from '../../../../../shared/components/field-error/field-error';
import { ProductUpload } from '../../../../../shared/components/product-upload/product-upload';
import { EditorStep, PROJECT_EDITOR_STEP_HOST } from './editor-step';

@Component({
  selector: 'app-project-info-step',
  imports: [IconField, InputIcon, InputText, Textarea, ProductUpload, FeatureCard, FieldError],
  templateUrl: './info-step.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: PROJECT_EDITOR_STEP_HOST,
})
export class InfoStep extends EditorStep {
  readonly uploadPrefix = 'project';
  readonly categoryTab = computed(() =>
    this.tab('categories', this.editor.draft().categories.length),
  );
  readonly aboutTab = computed(() => this.tab('aboutCards', this.editor.draft().aboutCards.length));

  selectCategory(index: number): void {
    this.selectTab('categories', index);
  }

  selectAbout(index: number): void {
    this.selectTab('aboutCards', index);
  }

  addCategory(): void {
    this.editor.addPoint('categories');
    this.tabAdded('categories', this.editor.draft().categories.length);
  }

  addAbout(): void {
    this.editor.addPoint('aboutCards');
    this.tabAdded('aboutCards', this.editor.draft().aboutCards.length);
  }

  removeCategory(index: number): void {
    this.editor.removePoint('categories', index);
    this.tabRemoved('categories', index, this.editor.draft().categories.length);
  }

  removeAbout(index: number): void {
    this.editor.removePoint('aboutCards', index);
    this.tabRemoved('aboutCards', index, this.editor.draft().aboutCards.length);
  }
}
