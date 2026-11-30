import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { MessageService } from 'primeng/api';

import { LanguageService } from '../../../../core/services/language.service';
import {
  readMedia,
  type LocalizedMedia,
  type Project,
  type ProjectImage,
} from '../../models/project.model';
import type { ProjectDetailRemoval } from '../../utils/project-detail-local-edits';
import { usableProjectImage } from '../../utils/project-detail-visual';
import { downloadProjectImage } from '../../utils/project-image-download';

@Component({
  selector: 'app-project-detail-gallery',
  templateUrl: './project-detail-gallery.html',
  styleUrl: '../../pages/project-detail/project-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectDetailGallery {
  readonly lang = inject(LanguageService);
  private readonly messages = inject(MessageService);
  readonly project = input.required<Project>();
  /** Asks the page to delete an image; what that does is decided there (temporary, local only). */
  readonly removed = output<ProjectDetailRemoval>();

  protected readonly images = computed(() =>
    this.project().gallery.filter((image) => usableProjectImage(this.media(image.image).imageUrl)),
  );

  protected media(image: LocalizedMedia): ProjectImage {
    return readMedia(image, this.lang.language());
  }

  protected download(image: LocalizedMedia): void {
    void downloadProjectImage(this.media(image)).catch(() =>
      this.messages.add({ severity: 'error', summary: this.lang.t('project.downloadFailed') }),
    );
  }
}
