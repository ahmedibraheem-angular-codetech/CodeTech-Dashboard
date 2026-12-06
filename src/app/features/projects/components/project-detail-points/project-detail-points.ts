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
  /** 'tabs' shows one item at a time (Figma); 'list' shows every row; 'stats' shows value cards. */
  readonly mode = input<'tabs' | 'list' | 'stats'>('list');
  readonly label = input('');
  readonly subjectLabel = input('');
  readonly titleLabel = input('');
  readonly bodyLabel = input('');
  /** Item images are icons (challenges, features), not photos. */
  readonly iconMedia = input(false);
  /** Caption above the item image (Figma), e.g. "Description background". */
  readonly imageLabel = input('');
  /** Shows a delete icon on every tab (Figma). The page decides what deleting does. */
  readonly removable = input(false);
  readonly removeLabel = input('');
  /**
   * When true with `removable`, the delete control stays visible but is disabled
   * (no emit). Used while item-delete has no backend contract.
   */
  readonly removeDisabled = input(false);
  /** White tab body and fields (Figma features tab) instead of the default light grey. */
  readonly whiteSurface = input(false);
  readonly removed = output<ProjectPoint>();
  protected readonly active = linkedSignal({ source: this.items, computation: () => 0 });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private revealed = false;

  constructor() {
    // The tab row scrolls sideways; keep the active tab visible whenever it changes.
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
