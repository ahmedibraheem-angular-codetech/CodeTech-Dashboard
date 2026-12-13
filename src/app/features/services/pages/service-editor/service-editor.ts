import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ViewEncapsulation,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
  ElementRef,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { watchBilingualModelErrors } from '../../../../shared/utils/bilingual-errors';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { catchError, finalize, map, of, switchMap } from 'rxjs';

import type { AppLanguage } from '../../../../core/i18n/translations';
import { AuthService } from '../../../../core/auth/auth.service';
import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { apiFailureMessage, loadFailureStatus } from '../../../../core/http/api-error';
import { LanguageService } from '../../../../core/services/language.service';
import { NetworkStatusService } from '../../../../core/services/network-status.service';
import {
  EditorShell,
  type EditorShellLabels,
} from '../../../../shared/components/editor-shell/editor-shell';
import { readMedia, type Project } from '../../../projects/models/project.model';
import { ProjectsService } from '../../../projects/services/projects.service';
import {
  SERVICE_STEPS,
  blankService,
  readLocale,
  type LocaleText,
  type Service,
} from '../../models/service.model';
import { ObjectUrls } from '../../../../shared/components/product-upload/object-urls';
import { ServicesService } from '../../services/services.service';
import {
  type ServicePageStatus,
  type ServiceProjectsStatus,
} from '../../constants/service.constants';
import {
  draftAddFaq,
  draftAddPoint,
  draftAddSector,
  draftAddWhy,
  draftClearPointImage,
  draftClearSectorImage,
  draftClearWhyIcon,
  draftClearWhyImage,
  draftRemoveFaq,
  draftRemovePoint,
  draftRemoveSector,
  draftRemoveWhy,
  draftSetFaq,
  draftSetField,
  draftSetPoint,
  draftSetPointImage,
  draftSetProject,
  draftSetSectorImage,
  draftSetWhyIcon,
  draftSetWhyImage,
  draftSetWhyImageTitle,
  draftSetWhyTitle,
  type ServiceImageFile,
  type ServicePointList,
} from '../../utils/service-draft';
import {
  createModeEditorState,
  editLoadSuccessState,
  type ServiceEditorLoadState,
} from '../../utils/service-editor-load';
import {
  decideNextStep,
  decidePreviousStep,
  decideSelectStep,
  type ServiceEditorNavDecision,
  type ServiceEditorNavInput,
} from '../../utils/service-editor-navigation';
import { evaluateServicePersist } from '../../utils/service-editor-persist';
import {
  clearServiceEditorDraft,
  readServiceEditorDraft,
  sameServiceSnapshot,
  writeServiceEditorDraft,
  type ServiceEditorDraftMode,
  type ServiceEditorDraftScope,
} from '../../utils/service-editor-draft-store';
import {
  FaqStep,
  FeaturesStep,
  ProjectsStep,
  SectorsStep,
  SolutionsStep,
  StagesStep,
  WhyStep,
} from './steps/service-steps';

export type { ServicePointList, ServiceImageFile };

@Component({
  selector: 'app-service-editor',
  imports: [
    EditorShell,
    ConfirmDialog,
    WhyStep,
    SolutionsStep,
    StagesStep,
    FeaturesStep,
    ProjectsStep,
    SectorsStep,
    FaqStep,
  ],
  templateUrl: './service-editor.html',
  styleUrl: './service-editor.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:beforeunload)': 'warnBeforeUnload($event)',
  },
})
export class ServiceEditor {
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly api = inject(ServicesService);
  private readonly objectUrls = inject(ObjectUrls);
  private readonly projectsApi = inject(ProjectsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly network = inject(NetworkStatusService);
  private readonly auth = inject(AuthService);
  private readonly confirm = viewChild.required(ConfirmDialog);
  readonly lang = inject(LanguageService);

  readonly id = input('');
  readonly steps = SERVICE_STEPS;
  readonly locale = signal<AppLanguage>(this.lang.language());
  readonly step = signal(0);
  readonly passed = signal(-1);
  readonly draft = signal<Service>(blankService());
  readonly status = signal<ServicePageStatus>(
    this.route.snapshot.data['mode'] === 'edit' ? 'loading' : 'ready',
  );
  readonly saving = signal(false);
  readonly nameError = signal(false);

  private readonly attempt = signal(0);

  protected readonly invalidLocales = watchBilingualModelErrors(
    (language) => this.stepInvalidIn(language),
    this.locale,
    this.attempt,
  );

  readonly projects = signal<Project[]>([]);
  readonly projectsStatus = signal<ServiceProjectsStatus>('loading');
  private readonly reload = signal(0);
  private readonly pristine = signal<Service | null>(null);
  private leaving = false;
  private recoveryHandled = false;
  readonly dirty = computed(
    () => this.status() === 'ready' && this.pristine() !== null && this.draft() !== this.pristine(),
  );

  readonly mode = toSignal(
    this.route.data.pipe(map((data) => (data['mode'] === 'edit' ? 'edit' : 'create'))),
    { initialValue: this.route.snapshot.data['mode'] === 'edit' ? 'edit' : 'create' },
  );
  readonly stepId = computed(() => SERVICE_STEPS[this.step()].id);
  readonly wizardSteps = computed(() =>
    this.steps
      .filter((item) => this.mode() !== 'edit' || item.id !== 'faq')
      .map((item) => ({
        id: item.id,
        ...this.stepLabel(item),
      })),
  );
  readonly shellLabels = computed<EditorShellLabels>(() => ({
    saveDraft: this.ui('service.saveDraft'),
    publish: this.ui('service.publish'),
    unpublish: this.ui('service.unpublish'),
    save: this.ui(this.mode() === 'edit' ? 'service.saveChanges' : 'common.save'),
    remove: this.ui('about.delete'),
    undo: this.ui('service.undo'),
    next: this.ui('service.next'),
    previous: this.ui('service.previous'),
    finish: this.ui('service.finish'),
    loading: this.ui('common.loading'),
    missing: this.ui('service.notFound'),
    error: this.ui('common.error'),
  }));
  readonly lastStep = computed(() => this.step() === SERVICE_STEPS.length - 1);

  private readonly editRequest = computed(() =>
    this.mode() === 'edit' && this.id() ? { id: this.id(), reload: this.reload() } : null,
  );

  constructor() {
    this.destroyRef.onDestroy(() => this.objectUrls.abandon(this.draft()));

    effect(() => {
      const editing = this.mode() === 'edit' && this.id();
      untracked(() => {
        if (editing) {
          return;
        }
        this.applyLoadState(createModeEditorState());
        void this.offerDraftRecovery(this.draft());
      });
    });

    effect(() => {
      const dirty = this.dirty();
      const draft = this.draft();
      const pristine = this.pristine();
      const step = this.step();
      const locale = this.locale();
      untracked(() => {
        if (!dirty || !pristine) {
          return;
        }
        this.persistLocalDraft(draft, pristine, step, locale);
      });
    });

    toObservable(this.editRequest)
      .pipe(
        switchMap((request) => {
          if (!request) {
            return of(null);
          }
          this.status.set('loading');
          this.recoveryHandled = false;
          return this.api.get(request.id).pipe(
            map((service) => ({ failed: false as const, id: request.id, service, error: null as unknown })),
            catchError((error: unknown) =>
              of({ failed: true as const, id: request.id, service: null, error }),
            ),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        if (!result) {
          return;
        }
        if (result.failed) {
          this.status.set(loadFailureStatus(result.error, this.network.online()));
          return;
        }
        if (!result.service) {
          this.clearPersistedDraftFor('edit', result.id);
          this.status.set('missing');
          return;
        }
        this.applyLoadState(editLoadSuccessState(result.service));
        void this.offerDraftRecovery(result.service);
      });

    this.loadProjects();
  }

  text(value: LocaleText): string {
    return readLocale(value, this.locale());
  }

  copy(key: string): string {
    return this.lang.lookup(key, this.locale()) ?? key;
  }

  ui(key: string): string {
    return this.lang.t(key);
  }

  private stepInvalidIn(language: AppLanguage): boolean {
    const stepId = SERVICE_STEPS[this.step()]?.id;
    return stepId === 'why' && !this.draft().name[language].trim();
  }

  private markInvalid(): void {
    this.attempt.update((value) => value + 1);
    setTimeout(() => this.focusFirstInvalid());
  }

  private focusFirstInvalid(): void {
    const root = this.host.nativeElement as HTMLElement;
    const target = root.querySelector<HTMLElement>(
      '.has-error input, .has-error textarea, input[aria-invalid="true"], textarea[aria-invalid="true"]',
    );
    target?.focus();
  }

  useLocale(language: AppLanguage): void {
    this.locale.set(language);
  }

  private stepLabel(item: { id: string; labelKey: string }): { label: string; labelKey: string } {
    const labelKey =
      this.mode() === 'edit' && item.id === 'sectors' ? 'service.step.sectorsFaq' : item.labelKey;
    return { label: this.ui(labelKey), labelKey };
  }

  readonly canDelete = computed(() => {
    const session = this.auth.session();
    return (
      this.mode() === 'edit' &&
      !!session?.profileLoaded &&
      this.auth.hasPermission('services.delete')
    );
  });

  async remove(): Promise<void> {
    const id = this.id();
    if (this.mode() !== 'edit' || !id || this.saving()) {
      return;
    }
    const accepted = await this.confirm().ask({
      title: this.ui('service.deleteTitle'),
      message: this.ui('service.deleteMessage'),
      confirmLabel: this.ui('about.delete'),
      cancelLabel: this.ui('common.cancel'),
      danger: true,
    });
    if (!accepted) {
      return;
    }
    this.api
      .remove(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.clearPersistedDraft();
          this.messages.add({ severity: 'success', summary: this.ui('service.deleted') });
          this.leaveForList();
        },
        error: (error: unknown) => {
          this.messages.add({
            severity: 'error',
            summary: apiFailureMessage(error, this.ui('common.error')),
          });
        },
      });
  }

  async canLeave(): Promise<boolean> {
    if (this.leaving || !this.dirty()) {
      return true;
    }
    const accepted = await this.confirm().ask({
      title: this.ui('service.leaveTitle'),
      message: this.ui('service.leaveMessage'),
      confirmLabel: this.ui('service.leaveConfirm'),
      cancelLabel: this.ui('common.cancel'),
      danger: true,
    });
    if (accepted) {
      this.clearPersistedDraft();
    }
    return accepted;
  }

  warnBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.dirty() && !this.leaving) {
      event.preventDefault();
    }
  }

  retry(): void {
    if (this.mode() === 'edit' && this.id()) {
      this.reload.update((value) => value + 1);
    }
  }

  loadProjects(): void {
    this.projectsStatus.set('loading');
    this.projectsApi
      .listAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (projects) => {
          this.projects.set(projects);
          this.projectsStatus.set('ready');
        },
        error: (error: unknown) => {
          if (this.projects().length > 0) {
            return;
          }
          this.projectsStatus.set(loadFailureStatus(error, this.network.online()));
        },
      });
  }

  select(index: number | undefined): void {
    this.applyNavDecision(decideSelectStep(this.navInput(), index));
  }

  next(): void {
    this.applyNavDecision(decideNextStep(this.navInput()));
  }

  previous(): void {
    this.applyNavDecision(decidePreviousStep(this.navInput()));
  }

  async confirmDraft(): Promise<void> {
    const accepted = await this.confirm().ask({
      title: this.ui('service.draftConfirmTitle'),
      message: this.ui('service.draftConfirmMessage'),
      confirmLabel: this.ui('common.save'),
      cancelLabel: this.ui('common.cancel'),
      neutral: true,
    });
    if (accepted) {
      this.saveDraft();
    }
  }

  saveDraft(): void {
    this.persist(false, 'service.draftSaved', this.mode() === 'create');
  }

  finish(): void {
    if (this.mode() === 'edit') {
      this.persist(this.draft().published, 'service.saved', true);
      return;
    }
    this.persist(true, 'service.saved', true);
  }

  updatePublished(published: boolean): void {
    this.persist(published, published ? 'service.saved' : 'service.draftSaved', false);
  }

  setField(key: 'name' | 'description', event: Event): void {
    const value = this.read(event);
    if (value === undefined) {
      return;
    }
    this.draft.update((current) => draftSetField(current, key, this.locale(), value));
    if (key === 'name') {
      this.nameError.set(false);
    }
  }

  setWhyImage(file: ServiceImageFile): void {
    this.draft.update((current) => draftSetWhyImage(current, this.locale(), file));
  }

  clearWhyImage(): void {
    this.draft.update((current) => draftClearWhyImage(current, this.locale()));
  }

  setWhyImageTitle(event: Event): void {
    const value = this.read(event);
    if (value === undefined) {
      return;
    }
    this.draft.update((current) => draftSetWhyImageTitle(current, this.locale(), value));
  }

  setWhyTitle(index: number, event: Event): void {
    const value = this.read(event);
    if (value === undefined) {
      return;
    }
    this.draft.update((current) => draftSetWhyTitle(current, index, this.locale(), value));
  }

  setWhyIcon(index: number, file: ServiceImageFile): void {
    this.draft.update((current) => draftSetWhyIcon(current, index, this.locale(), file));
  }

  clearWhyIcon(index: number): void {
    this.draft.update((current) => draftClearWhyIcon(current, index, this.locale()));
  }

  addWhy(): void {
    this.draft.update((current) => draftAddWhy(current));
  }

  removeWhy(index: number): void {
    this.draft.update((current) => draftRemoveWhy(current, index));
  }

  setPoint(list: ServicePointList, index: number, field: 'title' | 'body', event: Event): void {
    const value = this.read(event);
    if (value === undefined) {
      return;
    }
    this.draft.update((current) =>
      draftSetPoint(current, list, index, field, this.locale(), value),
    );
  }

  addPoint(list: ServicePointList): void {
    this.draft.update((current) => draftAddPoint(current, list));
  }

  removePoint(list: ServicePointList, index: number): void {
    this.draft.update((current) => draftRemovePoint(current, list, index));
  }

  setPointImage(list: ServicePointList, index: number, file: ServiceImageFile): void {
    this.draft.update((current) => draftSetPointImage(current, list, index, this.locale(), file));
  }

  clearPointImage(list: ServicePointList, index: number): void {
    this.draft.update((current) => draftClearPointImage(current, list, index, this.locale()));
  }

  stageLabel(index: number): string {
    const order = index + 1;
    const ordinalKey = `service.stageOrder.${order}`;
    const ordinal = this.copy(ordinalKey);
    const suffix = ordinal === ordinalKey ? String(order) : ordinal;
    return `${this.copy('service.stageItem')} ${suffix}`.trim();
  }

  projectSelected(projectId: string): boolean {
    return this.draft().projectIds.includes(projectId);
  }

  projectCoverUrl(project: Project): string {
    return readMedia(project.cover, this.locale()).imageUrl;
  }

  setProject(projectId: string, selected: boolean): void {
    this.draft.update((current) => draftSetProject(current, projectId, selected));
  }

  addSector(): void {
    this.draft.update((current) => draftAddSector(current));
  }

  removeSector(index: number): void {
    this.draft.update((current) => draftRemoveSector(current, index));
  }

  setSectorImage(index: number, file: ServiceImageFile): void {
    this.draft.update((current) => draftSetSectorImage(current, index, this.locale(), file));
  }

  clearSectorImage(index: number): void {
    this.draft.update((current) => draftClearSectorImage(current, index, this.locale()));
  }

  setFaq(index: number, field: 'question' | 'answer', event: Event): void {
    const value = this.read(event);
    if (value === undefined) {
      return;
    }
    this.draft.update((current) => draftSetFaq(current, index, field, this.locale(), value));
  }

  addFaq(): void {
    this.draft.update((current) => draftAddFaq(current));
  }

  removeFaq(index: number): void {
    this.draft.update((current) => draftRemoveFaq(current, index));
  }

  private persist(
    published: boolean,
    message: 'service.saved' | 'service.draftSaved',
    leave: boolean,
  ): void {
    const evaluation = evaluateServicePersist(this.draft(), published, {
      saving: this.saving(),
      status: this.status(),
      projects: this.projects(),
      projectsStatus: this.projectsStatus(),
    });
    if (evaluation.kind === 'busy') {
      return;
    }
    if (evaluation.kind === 'nameError') {
      this.nameError.set(true);
      this.step.set(evaluation.step);
      this.markInvalid();
      return;
    }

    const current = evaluation.service;
    this.saving.set(true);
    this.api
      .save(current)
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (saved) => {
          this.objectUrls.sync(current, saved);
          this.clearPersistedDraft();
          this.draft.set(saved);
          this.markSaved(saved);
          this.nameError.set(false);
          this.messages.add({ severity: 'success', summary: this.lang.t(message) });
          if (leave) {
            this.leaveForList();
          }
        },
        error: (error: unknown) => {
          this.messages.add({
            severity: 'error',
            summary: apiFailureMessage(error, this.lang.t('common.error')),
          });
        },
      });
  }

  private navInput(): ServiceEditorNavInput {
    return {
      mode: this.mode() === 'edit' ? 'edit' : 'create',
      saving: this.saving(),
      step: this.step(),
      draft: this.draft(),
    };
  }

  private applyNavDecision(decision: ServiceEditorNavDecision): void {
    switch (decision.kind) {
      case 'noop':
        return;
      case 'nameError':
        this.nameError.set(true);
        this.markInvalid();
        return;
      case 'navigateList':
        void this.router.navigate(['/services']);
        return;
      case 'setStep':
        this.step.set(decision.step);
        return;
      case 'advance':
        this.passed.update((current) => Math.max(current, decision.from));
        this.step.set(decision.from + 1);
        return;
    }
  }

  private leaveForList(): void {
    this.leaving = true;
    void this.router.navigate(['/services']).then(
      (navigated) => {
        if (!navigated) {
          this.leaving = false;
        }
      },
      (error: unknown) => {
        this.leaving = false;
        throw error;
      },
    );
  }

  private markSaved(service: Service): void {
    this.pristine.set(service);
  }

  private applyLoadState(state: ServiceEditorLoadState): void {
    this.draft.set(state.draft);
    this.markSaved(state.draft);
    this.step.set(state.step);
    this.passed.set(state.passed);
    this.nameError.set(state.nameError);
    this.status.set(state.status);
  }

  private draftScope(mode = this.editorMode(), recordId = this.id()): ServiceEditorDraftScope | null {
    const userKey = this.auth.session()?.email?.trim() ?? '';
    if (!userKey) {
      return null;
    }
    return {
      userKey,
      mode,
      recordId: mode === 'create' ? 'new' : recordId,
    };
  }

  private editorMode(): ServiceEditorDraftMode {
    return this.mode() === 'edit' ? 'edit' : 'create';
  }

  private persistLocalDraft(
    draft: Service,
    base: Service,
    step: number,
    locale: AppLanguage,
  ): void {
    const scope = this.draftScope();
    if (!scope) {
      return;
    }
    writeServiceEditorDraft(scope, { base, draft, step, locale });
  }

  private clearPersistedDraft(): void {
    const scope = this.draftScope();
    if (scope) {
      clearServiceEditorDraft(scope);
    }
  }

  private clearPersistedDraftFor(mode: ServiceEditorDraftMode, recordId: string): void {
    const scope = this.draftScope(mode, recordId);
    if (scope) {
      clearServiceEditorDraft(scope);
    }
  }

  private async offerDraftRecovery(current: Service): Promise<void> {
    if (this.recoveryHandled || this.status() !== 'ready') {
      return;
    }
    const scope = this.draftScope();
    if (!scope) {
      return;
    }
    const stored = readServiceEditorDraft(scope);
    if (!stored) {
      return;
    }
    if (!sameServiceSnapshot(stored.base, current)) {
      clearServiceEditorDraft(scope);
      return;
    }
    if (sameServiceSnapshot(stored.draft, current)) {
      clearServiceEditorDraft(scope);
      return;
    }
    this.recoveryHandled = true;
    await Promise.resolve();
    const accepted = await this.confirm().ask({
      title: this.ui('service.draftRecoveryTitle'),
      message: this.ui('service.draftRecoveryMessage'),
      confirmLabel: this.ui('service.draftRecoveryRestore'),
      cancelLabel: this.ui('service.draftRecoveryDiscard'),
      neutral: true,
    });
    if (!accepted) {
      clearServiceEditorDraft(scope);
      return;
    }
    this.draft.set(structuredClone(stored.draft));
    this.step.set(stored.step);
    this.locale.set(stored.locale);
    this.nameError.set(false);
  }

  private read(event: Event): string | undefined {
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
      return target.value;
    }
    return undefined;
  }
}
