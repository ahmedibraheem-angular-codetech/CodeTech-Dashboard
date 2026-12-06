import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';

import type { AppLanguage } from '../../../../core/i18n/language';
import { readLocale, type LocaleText, type ProjectPoint } from '../../models/project.model';
import { projectPointVisual } from '../../utils/project-detail-visual';

@Component({
  selector: 'app-project-detail-points',
  templateUrl: './project-detail-points.html',
  styleUrl: '../../pages/project-detail/project-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectDetailPoints {
  readonly items = input.required<readonly ProjectPoint[]>();
  readonly locale = input.required<AppLanguage>();
  readonly mode = input<'tabs' | 'list' | 'stats'>('list');
  readonly label = input('');
  readonly subjectLabel = input('');
  readonly titleLabel = input('');
  readonly bodyLabel = input('');
  readonly iconMedia = input(false);
  readonly imageLabel = input('');
  readonly removable = input(false);
  readonly removeLabel = input('');
  readonly removeDisabled = input(false);
  readonly whiteSurface = input(false);
  readonly removed = output<ProjectPoint>();
  protected readonly active = linkedSignal({ source: this.items, computation: () => 0 });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private revealed = false;

  constructor() {
    afterRenderEffect(() => {
      const index = this.current();
      if (this.mode() !== 'tabs') {
        return;
      }
      if (!this.revealed) {
        this.revealed = true;
        return;
      }
      this.host.nativeElement
        .querySelectorAll<HTMLElement>('.detail-tabs__item')
        [index]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }

  protected select(index: number): void {
    this.active.set(index);
  }

  protected remove(item: ProjectPoint): void {
    if (this.removeDisabled()) {
      return;
    }
    this.removed.emit(item);
  }

  protected current(): number {
    return Math.min(this.active(), Math.max(this.items().length - 1, 0));
  }

  protected text(value: LocaleText): string {
    return readLocale(value, this.locale()) || value.ar;
  }

  protected visual(entry: ProjectPoint) {
    return projectPointVisual(entry, this.locale());
  }
}
