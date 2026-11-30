import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { MessageService } from 'primeng/api';

import type { AppLanguage } from '../../../../core/i18n/language';
import { LanguageService } from '../../../../core/services/language.service';
import { readLocale, readMedia, type LocaleText, type Project } from '../../models/project.model';
import type { ProjectDetailRemoval } from '../../utils/project-detail-local-edits';
import { projectPointVisual, usableProjectImage } from '../../utils/project-detail-visual';
import { localeFilled } from '../../utils/project-field-rules';
import { downloadProjectImage } from '../../utils/project-image-download';
import { StateView } from '../../../../shared/components/state-view/state-view';
import { ProjectDetailPoints } from '../project-detail-points/project-detail-points';

export type ProjectDetailSection = 'about' | 'challenges' | 'solutions' | 'features' | 'results';

@Component({
  selector: 'app-project-detail-data',
  imports: [ProjectDetailPoints, StateView],
  templateUrl: './project-detail-data.html',
  styleUrl: '../../pages/project-detail/project-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectDetailData {
  readonly lang = inject(LanguageService);
  private readonly messages = inject(MessageService);
  readonly project = input.required<Project>();
  readonly locale = input.required<AppLanguage>();
  readonly section = input.required<ProjectDetailSection>();
  /** Asks the page to delete an item; what that does is decided there (temporary, local only). */
  readonly removed = output<ProjectDetailRemoval>();

  protected readonly aboutCards = computed(() => this.points('aboutCards'));
  protected readonly challenges = computed(() => this.points('challenges'));
  protected readonly solutions = computed(() => this.points('solutions'));
  protected readonly features = computed(() => this.points('features'));
  protected readonly results = computed(() => this.points('results'));
  /** Tools are image-only in the API, so only tools with a usable image are listed. */
  protected readonly tools = computed(() =>
    this.project().tools.filter((entry) => !!projectPointVisual(entry, this.locale()).image),
  );
  protected readonly solutionsImage = computed(() => {
    const entry = this.project().solutionsImage;
    const media = readMedia(entry.image, this.locale());
    return usableProjectImage(media.imageUrl) ? { ...entry, media } : null;
  });
  protected readonly coverUrl = computed(() => {
    const url = readMedia(this.project().cover, this.locale()).imageUrl;
    return usableProjectImage(url) ? url : '';
  });

  protected readonly thumbUrl = computed(() => {
    const url = readMedia(this.project().thumb, this.locale()).imageUrl;
    return usableProjectImage(url) ? url : '';
  });

  protected text(value: LocaleText): string {
    return readLocale(value, this.locale()) || value.ar;
  }

  protected summary(): string {
    const value = this.project().summary;
    return readLocale(value, this.locale()) || value.ar;
  }

  protected readonly categories = computed(() =>
    this.project().categories.filter((entry) => {
      const art = projectPointVisual(entry, this.locale());
      return localeFilled(entry.title) || !!art.image || !!art.icon;
    }),
  );

  /** True when the active section has nothing to show, so the tab renders an empty state. */
  protected readonly empty = computed(() => {
    switch (this.section()) {
      case 'about':
        return false;
      case 'challenges':
        return !this.challenges().length && !this.tools().length;
      case 'solutions':
        return !this.solutions().length && !this.solutionsImage();
      case 'features':
        return !this.features().length;
      case 'results':
        return !this.results().length;
    }
  });

  protected categoryVisual(entry: Project['categories'][number]) {
    return projectPointVisual(entry, this.locale());
  }

  protected toolVisual(entry: Project['tools'][number]) {
    return projectPointVisual(entry, this.locale());
  }

  protected downloadTool(entry: Project['tools'][number]): void {
    void downloadProjectImage(readMedia(entry.image, this.locale())).catch(() =>
      this.messages.add({ severity: 'error', summary: this.lang.t('project.downloadFailed') }),
    );
  }

  private points(list: 'aboutCards' | 'challenges' | 'solutions' | 'features' | 'results') {
    return this.project()[list].filter((entry) => {
      const art = projectPointVisual(entry, this.locale());
      return localeFilled(entry.title) || localeFilled(entry.body) || !!art.image || !!art.icon;
    });
  }
}
