import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { catchError, map, of, switchMap } from 'rxjs';

import { loadFailureStatus } from '../../../../core/http/api-error';
import { BreadcrumbService } from '../../../../core/services/breadcrumb.service';
import { LanguageService } from '../../../../core/services/language.service';
import { NetworkStatusService } from '../../../../core/services/network-status.service';
import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { PageTabs, type PageTab } from '../../../../shared/components/page-tabs/page-tabs';
import { StateView } from '../../../../shared/components/state-view/state-view';
import { HasPermissionDirective } from '../../../../shared/directives/has-permission.directive';
import { ProjectDetailData } from '../../components/project-detail-data/project-detail-data';
import { ProjectDetailGallery } from '../../components/project-detail-gallery/project-detail-gallery';
import { ProjectDetailIdentity } from '../../components/project-detail-identity/project-detail-identity';
import { PROJECT_STEPS } from '../../constants/project-steps';
import { readLocale, type Project } from '../../models/project.model';
import { ProjectsService } from '../../services/projects.service';
import {
  ProjectDetailLocalEdits,
  type ProjectDetailRemoval,
} from '../../utils/project-detail-local-edits';

@Component({
  selector: 'app-project-detail',
  imports: [
    PageHeader,
    RouterLink,
    StateView,
    PageTabs,
    ConfirmDialog,
    HasPermissionDirective,
    ProjectDetailData,
    ProjectDetailGallery,
    ProjectDetailIdentity,
  ],
  templateUrl: './project-detail.html',
  styleUrl: './project-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectDetailPage {
  private readonly api = inject(ProjectsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly breadcrumbs = inject(BreadcrumbService);
  private readonly messages = inject(MessageService);
  private readonly network = inject(NetworkStatusService);
  private readonly confirm = viewChild.required(ConfirmDialog);
  readonly lang = inject(LanguageService);
  readonly id = input.required<string>();
  readonly item = signal<Project | null>(null);
  /**
   * Item and image deletion have no backend endpoint yet, so they only change this page's local
   * state (see `ProjectDetailLocalEdits`). Featuring is persisted through `ProjectsService.setFeatured`.
   */
  protected readonly localEdits = new ProjectDetailLocalEdits();
  protected readonly featuring = signal(false);
  /** The loaded project with the locally removed items hidden. */
  protected readonly shownItem = computed(() => {
    const project = this.item();
    return project ? this.localEdits.apply(project) : null;
  });
  readonly status = signal<'loading' | 'ready' | 'missing' | 'error' | 'offline'>('loading');
  readonly tab = signal<string>(PROJECT_STEPS[0].id);
  // The SEO step exists only in the editor; the read-only details page does not show it.
  readonly tabs: readonly PageTab[] = PROJECT_STEPS.filter(({ id }) => id !== 'seo').map(
    ({ id, labelKey }) => ({
      id,
      labelKey:
        id === 'challenges'
          ? 'project.step.challengesEdit'
          : id === 'solutions'
            ? 'project.step.solutionsEdit'
            : labelKey,
    }),
  );
  private readonly reload = signal(0);
  private readonly request = computed(() => ({ id: this.id(), reload: this.reload() }));
  private labeledUrl = '';

  constructor() {
    toObservable(this.request)
      .pipe(
        switchMap(({ id }) => {
          this.status.set('loading');
          this.item.set(null);
          this.localEdits.reset();
          this.tab.set(PROJECT_STEPS[0].id);
          return this.api.get(id).pipe(
            map((project) => ({ ok: true as const, id, project })),
            catchError((error: unknown) => of({ ok: false as const, id, error })),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        if (!result.ok) {
          this.relabel('', '');
          this.status.set(loadFailureStatus(result.error, this.network.online()));
          return;
        }
        this.item.set(result.project);
        this.status.set(result.project ? 'ready' : 'missing');
        this.relabel(
          result.project ? `/projects/${result.id}` : '',
          result.project ? this.title(result.project) : '',
        );
      });
    this.destroyRef.onDestroy(() => this.relabel('', ''));
  }

  protected retry(): void {
    this.reload.update((value) => value + 1);
  }

  /** Keeps exactly one breadcrumb label: the one for the project currently shown. */
  private relabel(url: string, label: string): void {
    if (this.labeledUrl && this.labeledUrl !== url) {
      this.breadcrumbs.clearLabel(this.labeledUrl);
    }
    this.labeledUrl = url;
    if (url) {
      this.breadcrumbs.setLabel(url, label);
    }
  }

  protected title(project: Project): string {
    return readLocale(project.name, this.lang.language()) || project.name.ar;
  }

  protected summary(project: Project): string {
    return readLocale(project.summary, this.lang.language()) || project.summary.ar;
  }

  protected chooseTab(value: string | number | undefined): void {
    if (typeof value === 'string') {
      this.tab.set(value);
    }
  }

  /** Confirms, then persists featuring or unfeaturing through PATCH /projects/{id}/feature. */
  protected async toggleFeatured(): Promise<void> {
    const project = this.item();
    if (!project || this.featuring()) {
      return;
    }
    const next = !project.featured;
    const accepted = await this.confirm().ask(
      next
        ? {
            title: this.lang.t('project.featureConfirmTitle'),
            message: this.lang.t('project.featureConfirmMessage'),
            confirmLabel: this.lang.t('project.featureConfirm'),
            cancelLabel: this.lang.t('common.cancel'),
            featured: true,
          }
        : {
            title: this.lang.t('project.unfeatureTitle'),
            message: this.lang.t('project.unfeatureMessage'),
            confirmLabel: this.lang.t('project.unfeatureConfirm'),
            cancelLabel: this.lang.t('common.cancel'),
          },
    );
    if (!accepted) {
      return;
    }
    this.featuring.set(true);
    this.api
      .setFeatured(project.id, next)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (saved) => {
          this.featuring.set(false);
          this.item.update((current) =>
            current ? { ...current, featured: saved.featured } : current,
          );
          this.messages.add({
            severity: 'success',
            summary: this.lang.t(saved.featured ? 'project.featured' : 'project.unfeatured'),
          });
        },
        error: () => {
          this.featuring.set(false);
          this.messages.add({ severity: 'error', summary: this.lang.t('common.error') });
        },
      });
  }

  /** TEMPORARY: confirms, then hides the item locally. Nothing is sent to the backend. */
  protected async confirmRemoval(removal: ProjectDetailRemoval): Promise<void> {
    const project = this.item();
    if (!project) {
      return;
    }
    const image = removal.kind === 'galleryImage' || removal.kind === 'identityImage';
    const accepted = await this.confirm().ask({
      title: this.lang.t(image ? 'project.galleryDeleteTitle' : 'project.removeItem'),
      message: this.lang.t(image ? 'project.removeImageMessage' : 'project.removeItemMessage'),
      confirmLabel: this.lang.t('about.delete'),
      cancelLabel: this.lang.t('common.cancel'),
      danger: true,
    });
    if (accepted) {
      this.localEdits.remove(project.id, removal);
    }
  }

  protected async removeProject(): Promise<void> {
    const project = this.item();
    if (!project) {
      return;
    }
    const accepted = await this.confirm().ask({
      title: this.lang.t('project.deleteTitle'),
      message: this.lang.t('project.deleteMessage'),
      confirmLabel: this.lang.t('about.delete'),
      cancelLabel: this.lang.t('common.cancel'),
      danger: true,
    });
    if (!accepted) {
      return;
    }
    this.api
      .remove(project.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.messages.add({ severity: 'success', summary: this.lang.t('project.deleted') });
          void this.router.navigate(['/projects']);
        },
        error: () => {
          this.messages.add({ severity: 'error', summary: this.lang.t('common.error') });
        },
      });
  }
}
