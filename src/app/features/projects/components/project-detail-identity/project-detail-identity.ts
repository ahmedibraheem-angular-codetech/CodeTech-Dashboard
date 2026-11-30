import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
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
import type { ProjectDetailRemoval } from '../../utils/project-detail-local-edits';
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
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private revealed = false;
  readonly project = input.required<Project>();
  readonly locale = input.required<AppLanguage>();
  /** Asks the page to delete a button or image; what that does is decided there (temporary). */
  readonly removed = output<ProjectDetailRemoval>();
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

  constructor() {
    // The tab row scrolls sideways; keep the active tab visible whenever it changes.
    afterRenderEffect(() => {
      const index = this.current();
      if (!this.revealed) {
        this.revealed = true;
        return;
      }
      this.host.nativeElement
        .querySelectorAll<HTMLElement>('.detail-tabs__item')
        [index]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }

  /** The selected button, kept inside the list when buttons are removed. */
  protected current(): number {
    return Math.min(this.identityIndex(), Math.max(this.buttons().length - 1, 0));
  }

  /** "Button First", "Button Second"... as in the editor tabs. */
  protected buttonLabel(index: number): string {
    const order = index + 1;
    const key = `project.identityButtonOrder.${order}`;
    const ordinal = this.lang.t(key);
    const suffix = ordinal === key ? String(order) : ordinal;
    return `${this.lang.t('project.identityButton')} ${suffix}`.trim();
  }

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
