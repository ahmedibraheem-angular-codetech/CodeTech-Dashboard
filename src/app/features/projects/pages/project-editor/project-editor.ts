import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  viewChild,
  effect,
  inject,
  input,
  signal,
  untracked,
  ElementRef,
} from '@angular/core';
import { AuthService } from '../../../../core/auth/auth.service';
import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { catchError, finalize, map, of, switchMap } from 'rxjs';

import { isApiError, loadFailureStatus, type FieldErrors } from '../../../../core/http/api-error';
import type { AppLanguage } from '../../../../core/i18n/translations';
import { LanguageService } from '../../../../core/services/language.service';
import { NetworkStatusService } from '../../../../core/services/network-status.service';
import {
  EditorShell,
  type EditorShellLabels,
} from '../../../../shared/components/editor-shell/editor-shell';
import { ObjectUrls } from '../../../../shared/components/product-upload/object-urls';
import {
  PROJECT_META_KEYWORD_MAX,
  PROJECT_SEO_DESCRIPTION_MAX,
  PROJECT_SUMMARY_MAX,
} from '../../constants/project-limits';
import { PROJECT_STEPS, SEO_STEP_INDEX } from '../../constants/project-steps';
import { watchBilingualModelErrors } from '../../../../shared/utils/bilingual-errors';
import {
  blankProject,
  readLocale,
  readMedia,
  type LocaleText,
  type Project,
  type ProjectImage,
} from '../../models/project.model';
import { downloadProjectImage } from '../../utils/project-image-download';
import { ProjectsService } from '../../services/projects.service';
import {
  draftAddGallery,
  draftAddIdentityButton,
  draftAddMedia,
  draftAddPoint,
  draftClearCover,
  draftClearGalleryImage,
  draftClearIdentityButtonImage,
  draftClearMediaImage,
  draftClearPointImage,
  draftClearSolutionsImage,
  draftRemoveGallery,
  draftRemoveIdentityButton,
  draftRemoveMedia,
  draftRemovePoint,
  draftSetCover,
  draftSetCoverText,
  draftSetGalleryImage,
  draftSetIdentityButtonImage,
  draftSetIdentityButtonText,
  draftSetLocaleField,
  draftSetMediaImage,
  draftSetPointField,
  draftSetAboutSubject,
  draftSetPointImage,
  draftSetSeo,
  draftSetSolutionsImage,
  draftSetSolutionsImageText,
  type ProjectMediaList,
  type ProjectPointList,
} from '../../utils/project-draft';
import {
  apiBodyField,
  clearServerErrorPaths,
  clearServerErrorPrefix,
  firstFieldErrorMessage,
  identityBodyErrorMessage,
  identityTitleErrorMessage,
  keywordsErrorMessage,
  nameErrorMessage,
  pointTitleBodyErrorMessage,
  slugErrorMessage,
  summaryErrorMessage,
} from '../../utils/project-errors';
import {
  isValidMetaKeywords,
  isValidProjectSlug,
  isValidProjectSummary,
  longestProjectKeywordLength,
} from '../../utils/project-field-rules';
import {
  createModeEditorState,
  editLoadSuccessState,
  type ProjectEditorLoadState,
} from '../../utils/project-editor-load';
import {
  decideNextStep,
  decidePreviousStep,
  decideSelectStep,
  type ProjectEditorNavDecision,
  type ProjectEditorNavInput,
} from '../../utils/project-editor-navigation';
import {
  evaluateProjectPersist,
  resolveServerErrorFocus,
} from '../../utils/project-editor-persist';
import {
  ChallengesStep,
  FeaturesStep,
  IdentityStep,
  InfoStep,
  ResultsStep,
  SeoStep,
  SolutionsStep,
} from './steps/project-steps';

@Component({
  selector: 'app-project-editor',
  imports: [
    ConfirmDialog,
    EditorShell,
    InfoStep,
    ChallengesStep,
    SolutionsStep,
    FeaturesStep,
    ResultsStep,
    IdentityStep,
    SeoStep,
  ],
  templateUrl: './project-editor.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.project-editor--create]': "mode() === 'create'",
    '(window:beforeunload)': 'warnBeforeUnload($event)',
  },
})
export class ProjectEditor {
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly api = inject(ProjectsService);
  private readonly objectUrls = inject(ObjectUrls);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly confirm = viewChild.required(ConfirmDialog);
  private readonly route = inject(ActivatedRoute);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly network = inject(NetworkStatusService);
  readonly lang = inject(LanguageService);

  readonly id = input('');
  readonly steps = PROJECT_STEPS;
  readonly locale = signal<AppLanguage>(this.lang.language());
  readonly step = signal(0);
  readonly passed = signal(-1);
  readonly draft = signal<Project>(blankProject());
  readonly status = signal<'loading' | 'ready' | 'missing' | 'error' | 'offline'>(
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
  readonly summaryMax = PROJECT_SUMMARY_MAX;
  readonly keywordsMax = PROJECT_META_KEYWORD_MAX;
  readonly descriptionMax = PROJECT_SEO_DESCRIPTION_MAX;
  readonly slugInvalid = computed(
    () => !isValidProjectSlug(readLocale(this.draft().seo.slug, this.locale())),
  );
  readonly summaryInvalid = computed(
    () => !isValidProjectSummary(readLocale(this.draft().summary, this.locale())),
  );
  readonly keywordsLongest = computed(() =>
    longestProjectKeywordLength(readLocale(this.draft().seo.keywords, this.locale())),
  );
  readonly keywordsInvalid = computed(
    () => !isValidMetaKeywords(readLocale(this.draft().seo.keywords, this.locale())),
  );
  readonly serverErrors = signal<FieldErrors>({});
  private readonly reload = signal(0);
  private readonly baseline = signal<Project | null>(null);
  private readonly pristine = signal<Project | null>(null);
  private leaving = false;
  readonly dirty = computed(
    () => this.status() === 'ready' && this.pristine() !== null && this.draft() !== this.pristine(),
  );

  readonly mode = toSignal(
    this.route.data.pipe(map((data) => (data['mode'] === 'edit' ? 'edit' : 'create'))),
    { initialValue: this.route.snapshot.data['mode'] === 'edit' ? 'edit' : 'create' },
  );
  readonly canDelete = computed(() => {
    const session = this.auth.session();
    return (
      this.mode() === 'edit' &&
      !!session?.profileLoaded &&
      this.auth.hasPermission('projects.delete')
    );
  });

  async remove(): Promise<void> {
    const id = this.id();
    if (this.mode() !== 'edit' || !id || this.saving()) {
      return;
    }
    const accepted = await this.confirm().ask({
      title: this.ui('project.deleteTitle'),
      message: this.ui('project.deleteMessage'),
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
          this.messages.add({ severity: 'success', summary: this.ui('project.deleted') });
          this.leaving = true;
          void this.router.navigate(['/projects']);
        },
        error: () => {
          this.messages.add({ severity: 'error', summary: this.ui('common.error') });
        },
      });
  }

  readonly stepId = computed(() => PROJECT_STEPS[this.step()].id);
  readonly wizardSteps = computed(() =>
    this.steps.map((item) => {
      const editKeys: Record<string, string> = {
        'project.step.challenges': 'project.step.challengesEdit',
        'project.step.solutions': 'project.step.solutionsEdit',
      };
      const labelKey = (this.mode() === 'edit' && editKeys[item.labelKey]) || item.labelKey;
      return { id: item.id, label: this.ui(labelKey), labelKey };
    }),
  );
  readonly shellLabels = computed<EditorShellLabels>(() => ({
    saveDraft: this.ui('project.saveDraft'),
    publish: this.ui('project.publish'),
    unpublish: this.ui('project.unpublish'),
    save: this.ui(this.mode() === 'edit' ? 'common.saveChanges' : 'common.save'),
    remove: this.ui('about.delete'),
    undo: this.ui('project.undo'),
    next: this.ui('project.next'),
    previous: this.ui('project.previous'),
    finish: this.ui('project.finish'),
    loading: this.ui('common.loading'),
    missing: this.ui('project.notFound'),
    error: this.ui('common.error'),
  }));
  readonly lastStep = computed(() => this.step() === PROJECT_STEPS.length - 1);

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
      });
    });

    toObservable(this.editRequest)
      .pipe(
        switchMap((request) => {
          if (!request) {
            return of(null);
          }
          this.status.set('loading');
          return this.api.get(request.id).pipe(
            map((project) => ({ failed: false as const, project })),
            catchError((error: unknown) => of({ failed: true as const, project: null, error })),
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
        if (!result.project) {
          this.status.set('missing');
          return;
        }
        this.applyLoadState(editLoadSuccessState(result.project));
      });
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
    const stepId = PROJECT_STEPS[this.step()]?.id;
    const result =
      stepId === 'about'
        ? !this.draft().name[language].trim()
        : stepId === 'seo'
          ? !isValidProjectSlug(this.draft().seo.slug[language]) ||
            !isValidMetaKeywords(this.draft().seo.keywords[language])
          : false;
    return result;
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

  undo(): void {
    const baseline = this.baseline();
    if (this.mode() !== 'edit' || !baseline || this.saving()) {
      return;
    }
    if (!this.dirty()) {
      this.messages.add({ severity: 'info', summary: this.ui('project.nothingToUndo') });
      return;
    }
    const current = this.draft();
    const restored = structuredClone(baseline);
    this.draft.set(restored);
    this.pristine.set(restored);
    this.objectUrls.abandon(current);
    this.nameError.set(false);
    this.serverErrors.set({});
    this.messages.add({ severity: 'info', summary: this.ui('project.undone') });
  }

  async canLeave(): Promise<boolean> {
    if (this.leaving || !this.dirty()) {
      return true;
    }
    return this.confirm().ask({
      title: this.ui('project.leaveTitle'),
      message: this.ui('project.leaveMessage'),
      confirmLabel: this.ui('project.leaveConfirm'),
      cancelLabel: this.ui('common.cancel'),
      danger: true,
    });
  }

  warnBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.leaving && this.dirty()) {
      event.preventDefault();
    }
  }

  retry(): void {
    if (this.mode() === 'edit' && this.id()) {
      this.reload.update((value) => value + 1);
    }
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
      title: this.ui('project.draftConfirmTitle'),
      message: this.ui('project.draftConfirmMessage'),
      confirmLabel: this.ui('common.save'),
      cancelLabel: this.ui('common.cancel'),
      neutral: true,
    });
    if (accepted) {
      this.saveDraft();
    }
  }

  saveDraft(): void {
    this.persist(false, 'project.draftSaved', this.mode() === 'create');
  }

  finish(): void {
    if (this.mode() === 'edit') {
      this.persist(this.draft().published, 'project.saved', true);
      return;
    }
    this.persist(true, 'project.saved', true);
  }

  updatePublished(published: boolean): void {
    this.persist(published, published ? 'project.saved' : 'project.draftSaved', false);
  }

  nameErrorText(): string {
    return nameErrorMessage(this.nameError(), this.locale(), this.serverErrors(), (key) =>
      this.copy(key),
    );
  }

  summaryErrorText(): string {
    return summaryErrorMessage(this.summaryInvalid(), this.locale(), this.serverErrors(), (key) =>
      this.copy(key),
    );
  }

  slugErrorText(): string {
    return slugErrorMessage(this.slugInvalid(), this.serverErrors(), (key) => this.copy(key));
  }

  keywordsErrorText(): string {
    return keywordsErrorMessage(this.keywordsInvalid(), this.locale(), this.serverErrors(), (key) =>
      this.copy(key),
    );
  }

  categoryTitleError(index: number): string {
    return this.pointError('categories', index, 'title');
  }

  categoryBodyError(index: number): string {
    return this.pointError('categories', index, 'body');
  }

  aboutTitleError(index: number): string {
    return this.pointError('aboutCards', index, 'title');
  }

  aboutBodyError(index: number): string {
    return this.pointError('aboutCards', index, 'body');
  }

  challengeTitleError(index: number): string {
    return this.pointError('challenges', index, 'title');
  }

  challengeBodyError(index: number): string {
    return this.pointError('challenges', index, 'body');
  }

  solutionTitleError(index: number): string {
    return this.pointError('solutions', index, 'title');
  }

  solutionBodyError(index: number): string {
    return this.pointError('solutions', index, 'body');
  }

  featureTitleError(index: number): string {
    return this.pointError('features', index, 'title');
  }

  featureBodyError(index: number): string {
    return this.pointError('features', index, 'body');
  }

  resultTitleError(index: number): string {
    return this.pointError('results', index, 'title');
  }

  resultBodyError(index: number): string {
    return this.pointError('results', index, 'body');
  }

  identityTitleError(index: number): string {
    return identityTitleErrorMessage(
      this.draft(),
      index,
      this.locale(),
      this.serverErrors(),
      (key) => this.copy(key),
    );
  }

  identityBodyError(index: number): string {
    return identityBodyErrorMessage(
      this.draft(),
      index,
      this.locale(),
      this.serverErrors(),
      (key) => this.copy(key),
    );
  }

  setField(key: 'name' | 'summary', event: Event): void {
    const value = this.read(event);
    if (value === undefined) {
      return;
    }
    const language = this.locale();
    this.draft.update((current) => draftSetLocaleField(current, key, language, value));
    if (key === 'name') {
      this.nameError.set(false);
      this.dropServerErrors(`title.${language}`);
    }
    if (key === 'summary') {
      this.dropServerErrors(`description.${language}`);
    }
  }

  setPoint(list: ProjectPointList, index: number, field: 'title' | 'body', event: Event): void {
    const value = this.read(event);
    if (value === undefined) {
      return;
    }
    const language = this.locale();
    this.draft.update((current) =>
      draftSetPointField(current, list, index, field, language, value),
    );
    const apiList =
      list === 'categories' ? 'tags' : list === 'aboutCards' ? 'overview_cards' : list;
    const apiField = field === 'title' ? 'title' : apiBodyField(list);
    this.dropServerErrors(`${apiList}.${index}.${apiField}.${language}`);
  }

  setAboutSubject(index: number, event: Event): void {
    const value = this.read(event);
    if (value === undefined) {
      return;
    }
    const language = this.locale();
    this.draft.update((current) => draftSetAboutSubject(current, index, language, value));
  }

  addPoint(list: ProjectPointList): void {
    this.draft.update((current) => draftAddPoint(current, list));
  }

  removePoint(list: ProjectPointList, index: number): void {
    this.draft.update((current) => draftRemovePoint(current, list, index));
  }

  setPointImage(list: ProjectPointList, index: number, file: { name: string; url: string }): void {
    this.draft.update((current) => draftSetPointImage(current, list, index, file));
  }

  setMediaImage(list: ProjectMediaList, index: number, file: { name: string; url: string }): void {
    this.draft.update((current) => draftSetMediaImage(current, list, index, file));
  }

  addMedia(list: ProjectMediaList): void {
    this.draft.update((current) => draftAddMedia(current, list));
  }

  removeMedia(list: ProjectMediaList, index: number): void {
    this.draft.update((current) => draftRemoveMedia(current, list, index));
  }

  setCover(kind: 'cover' | 'thumb', file: { name: string; url: string }): void {
    const language = this.locale();
    this.draft.update((current) => draftSetCover(current, kind, language, file));
  }

  clearCover(kind: 'cover' | 'thumb'): void {
    const language = this.locale();
    this.draft.update((current) => draftClearCover(current, kind, language));
  }

  clearPointImage(list: ProjectPointList, index: number): void {
    this.draft.update((current) => draftClearPointImage(current, list, index));
  }

  clearMediaImage(list: ProjectMediaList, index: number): void {
    this.draft.update((current) => draftClearMediaImage(current, list, index));
  }

  clearSolutionsImage(): void {
    const language = this.locale();
    this.draft.update((current) => draftClearSolutionsImage(current, language));
  }

  clearGalleryImage(index: number): void {
    const language = this.locale();
    this.draft.update((current) => draftClearGalleryImage(current, index, language));
  }

  setCoverText(key: 'coverTitle' | 'coverAlt' | 'thumbTitle' | 'thumbAlt', event: Event): void {
    const value = this.read(event);
    if (value === undefined) {
      return;
    }
    const language = this.locale();
    this.draft.update((current) => draftSetCoverText(current, key, language, value));
    const path =
      key === 'coverTitle'
        ? `cover_title.${language}`
        : key === 'coverAlt'
          ? `cover_alt.${language}`
          : key === 'thumbTitle'
            ? `thumbnail_title.${language}`
            : `thumbnail_alt.${language}`;
    this.dropServerErrors(path);
  }

  setSolutionsImage(file: { name: string; url: string }): void {
    const language = this.locale();
    this.draft.update((current) => draftSetSolutionsImage(current, language, file));
  }

  setSolutionsImageText(field: 'title' | 'body', event: Event): void {
    const value = this.read(event);
    if (value === undefined) {
      return;
    }
    const language = this.locale();
    this.draft.update((current) => draftSetSolutionsImageText(current, field, language, value));
    const path =
      field === 'title' ? `solutions_image_title.${language}` : `solutions_image_alt.${language}`;
    this.dropServerErrors(path);
  }

  setGalleryImage(index: number, file: { name: string; url: string }): void {
    const language = this.locale();
    this.draft.update((current) => draftSetGalleryImage(current, index, language, file));
  }

  addGallery(): void {
    this.draft.update((current) => draftAddGallery(current));
  }

  async confirmRemoveGallery(index: number): Promise<void> {
    const accepted = await this.confirm().ask({
      title: this.ui('project.galleryDeleteTitle'),
      message: this.ui('project.galleryDeleteMessage'),
      confirmLabel: this.ui('about.delete'),
      cancelLabel: this.ui('common.cancel'),
      danger: true,
    });
    if (accepted) {
      this.removeGallery(index);
    }
  }

  removeGallery(index: number): void {
    this.draft.update((current) => draftRemoveGallery(current, index));
  }

  identityButtonLabel(index: number): string {
    const order = index + 1;
    const ordinalKey = `project.identityButtonOrder.${order}`;
    const ordinal = this.copy(ordinalKey);
    const suffix = ordinal === ordinalKey ? String(order) : ordinal;
    return `${this.copy('project.identityButton')} ${suffix}`.trim();
  }

  setIdentityButtonText(index: number, field: 'title' | 'body', event: Event): void {
    const value = this.read(event);
    if (value === undefined) {
      return;
    }
    const language = this.locale();
    this.draft.update((current) =>
      draftSetIdentityButtonText(current, index, field, language, value),
    );
    const apiField = field === 'title' ? 'title' : 'short_description';
    this.dropServerErrors(`identity_items.${index}.${apiField}.${language}`);
  }

  addIdentityButton(): void {
    this.draft.update((current) => draftAddIdentityButton(current));
  }

  removeIdentityButton(index: number): void {
    this.draft.update((current) => draftRemoveIdentityButton(current, index));
  }

  setIdentityButtonImage(
    buttonIndex: number,
    imageIndex: number,
    file: { name: string; url: string },
  ): void {
    this.draft.update((current) =>
      draftSetIdentityButtonImage(current, buttonIndex, imageIndex, file),
    );
  }

  clearIdentityButtonImage(buttonIndex: number, imageIndex: number): void {
    this.draft.update((current) => draftClearIdentityButtonImage(current, buttonIndex, imageIndex));
  }

  downloadGallery(index: number): void {
    const image = this.draft().gallery[index]?.image;
    if (image) {
      this.download(readMedia(image, this.locale()));
    }
  }

  downloadIdentityImage(buttonIndex: number, imageIndex: number): void {
    const image = this.draft().identityButtons[buttonIndex]?.images[imageIndex]?.image;
    if (image) {
      this.download(readMedia(image, this.locale()));
    }
  }

  private download(image: ProjectImage): void {
    void downloadProjectImage(image).catch(() =>
      this.messages.add({ severity: 'error', summary: this.lang.t('project.downloadFailed') }),
    );
  }

  keywordChips(): string[] {
    return readLocale(this.draft().seo.keywords, this.locale())
      .split(/[,،]/)
      .map((part) => part.trim())
      .filter(Boolean);
  }

  keywordKey(event: Event): void {
    const key = (event as KeyboardEvent).key;
    if (key === ',' || key === '،') {
      event.preventDefault();
      this.addKeywords(event);
    }
  }

  addKeywords(event: Event): void {
    const input = event.target as HTMLInputElement;
    const added = input.value
      .split(/[,،]/)
      .map((part) => part.trim())
      .filter(Boolean);
    input.value = '';
    if (!added.length) {
      return;
    }
    const language = this.locale();
    const next = [...this.keywordChips(), ...added].join(', ');
    this.draft.update((current) => draftSetSeo(current, 'keywords', language, next));
    this.dropServerErrorPrefix(`meta_keywords.${language}`);
  }

  removeKeyword(index: number): void {
    const language = this.locale();
    const next = this.keywordChips()
      .filter((_, at) => at !== index)
      .join(', ');
    this.draft.update((current) => draftSetSeo(current, 'keywords', language, next));
    this.dropServerErrorPrefix(`meta_keywords.${language}`);
  }

  setSeo(field: keyof Project['seo'], event: Event): void {
    const value = this.read(event);
    if (value === undefined) {
      return;
    }
    const language = this.locale();
    this.draft.update((current) => draftSetSeo(current, field, language, value));
    if (field === 'slug') {
      this.dropServerErrors('slug');
    } else if (field === 'keywords') {
      this.dropServerErrorPrefix(`meta_keywords.${language}`);
    } else if (field === 'title') {
      this.dropServerErrors(`meta_title.${language}`);
    } else if (field === 'description') {
      this.dropServerErrors(`meta_description.${language}`);
    }
  }

  private pointError(
    list: 'categories' | 'aboutCards' | 'challenges' | 'solutions' | 'features' | 'results',
    index: number,
    field: 'title' | 'body',
  ): string {
    return pointTitleBodyErrorMessage(
      this.draft(),
      list,
      index,
      field,
      this.locale(),
      this.serverErrors(),
      (key) => this.copy(key),
    );
  }

  private persist(
    published: boolean,
    message: 'project.saved' | 'project.draftSaved',
    leave: boolean,
  ): void {
    const evaluation = evaluateProjectPersist(this.draft(), published, {
      saving: this.saving(),
      status: this.status(),
    });
    switch (evaluation.kind) {
      case 'busy':
        return;
      case 'nameError':
        this.nameError.set(true);
        this.step.set(evaluation.step);
        this.markInvalid();
        return;
      case 'summaryInvalid':
        if (evaluation.locale) {
          this.useLocale(evaluation.locale);
        }
        this.step.set(evaluation.step);
        this.markInvalid();
        return;
      case 'repeaterInvalid':
        if (evaluation.preferAr) {
          this.useLocale('ar');
        }
        this.step.set(evaluation.step);
        this.markInvalid();
        return;
      case 'seoInvalid':
        if (evaluation.locale) {
          this.useLocale(evaluation.locale);
        }
        this.step.set(evaluation.step);
        this.markInvalid();
        return;
      case 'ready':
        break;
    }

    const previous = this.draft();
    const current = evaluation.project;
    this.saving.set(true);
    this.api
      .save(current)
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (saved) => {
          this.objectUrls.sync(previous, saved);
          this.draft.set(saved);
          this.markSaved(saved);
          this.nameError.set(false);
          this.serverErrors.set({});
          this.messages.add({ severity: 'success', summary: this.lang.t(message) });
          if (leave) {
            this.leaving = true;
            void this.router.navigate(['/projects']);
          }
        },
        error: (error: unknown) => {
          if (isApiError(error) && error.kind === 'validation') {
            this.applyServerErrors(error.fieldErrors);
            this.messages.add({
              severity: 'error',
              summary:
                firstFieldErrorMessage(error.fieldErrors) ||
                error.serverMessage ||
                this.lang.t('common.error'),
            });
            return;
          }
          this.messages.add({
            severity: 'error',
            summary:
              isApiError(error) && error.serverMessage
                ? error.serverMessage
                : this.lang.t('common.error'),
          });
        },
      });
  }

  private applyServerErrors(fieldErrors: FieldErrors): void {
    this.serverErrors.set(fieldErrors);
    const focus = resolveServerErrorFocus(fieldErrors);
    if (focus.language) {
      this.useLocale(focus.language);
    }
    if (focus.stepIndex >= 0) {
      this.step.set(focus.stepIndex);
    }
  }

  private dropServerErrors(...paths: string[]): void {
    if (paths.length === 0 || Object.keys(this.serverErrors()).length === 0) {
      return;
    }
    this.serverErrors.update((current) => clearServerErrorPaths(current, paths));
  }

  private dropServerErrorPrefix(prefix: string): void {
    if (Object.keys(this.serverErrors()).length === 0) {
      return;
    }
    this.serverErrors.update((current) => clearServerErrorPrefix(current, prefix));
  }

  private navInput(): ProjectEditorNavInput {
    return {
      mode: this.mode() === 'edit' ? 'edit' : 'create',
      saving: this.saving(),
      step: this.step(),
      draft: this.draft(),
      passed: this.passed(),
    };
  }

  private applyNavDecision(decision: ProjectEditorNavDecision): void {
    switch (decision.kind) {
      case 'noop':
        return;
      case 'nameError':
        this.nameError.set(true);
        this.markInvalid();
        return;
      case 'blocked':
        if (decision.locale) {
          this.useLocale(decision.locale);
        }
        this.markInvalid();
        return;
      case 'navigateList':
        void this.router.navigate(['/projects']);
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

  private markSaved(project: Project): void {
    this.baseline.set(structuredClone(project));
    this.pristine.set(project);
  }

  private applyLoadState(state: ProjectEditorLoadState): void {
    this.draft.set(state.draft);
    this.markSaved(state.draft);
    this.step.set(state.step);
    this.passed.set(state.passed);
    this.nameError.set(state.nameError);
    this.serverErrors.set(state.serverErrors);
    this.status.set(state.status);
  }

  private read(event: Event): string | undefined {
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
      return target.value;
    }
    return undefined;
  }
}
