import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { MessageService } from 'primeng/api';

import type { AppLanguage } from '../../../../core/i18n/language';
import { LanguageService } from '../../../../core/services/language.service';
import { StateView } from '../../../../shared/components/state-view/state-view';
import {
  readLocale,
  readMedia,
  type LocaleText,
  type LocalizedMedia,
  type Project,
} from '../../models/project.model';
import { usableProjectImage } from '../../utils/project-detail-visual';
import { localeFilled } from '../../utils/project-field-rules';
import { downloadProjectImage } from '../../utils/project-image-download';

@Component({
  selector: 'app-project-detail-identity',
  imports: [StateView],
  templateUrl: './project-detail-identity.html',
  styleUrl: '../../pages/project-detail/project-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectDetailIdentity {
  readonly lang = inject(LanguageService);
  private readonly messages = inject(MessageService);
  readonly project = input.required<Project>();
  readonly locale = input.required<AppLanguage>();
  /** Selected button, reset to the first one whenever another project is shown. */
  readonly identityIndex = linkedSignal({
    source: () => this.project().id,
    computation: () => 0,
  });

  protected readonly buttons = computed(() =>
    this.project().identityButtons.filter((button) => {
      const hasImage = button.images.some((image) =>
        usableProjectImage(readMedia(image.image, this.locale()).imageUrl),
      );
      return localeFilled(button.title) || localeFilled(button.body) || hasImage;
    }),
  );

  protected text(value: LocaleText): string {
    return readLocale(value, this.locale()) || value.ar;
  }

  protected mediaUrl(image: LocalizedMedia): string {
    return readMedia(image, this.locale()).imageUrl;
  }

  protected show(url: string): boolean {
    return usableProjectImage(url);
  }

  protected download(image: LocalizedMedia): void {
    void downloadProjectImage(readMedia(image, this.locale())).catch(() =>
      this.messages.add({ severity: 'error', summary: this.lang.t('project.downloadFailed') }),
    );
  }
}
