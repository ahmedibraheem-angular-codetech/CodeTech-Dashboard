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

import type { AppLanguage } from '../../../../core/i18n/translations';
import { LanguageService } from '../../../../core/services/language.service';
import { NetworkStatusService } from '../../../../core/services/network-status.service';
import {
  EditorShell,
  type EditorShellLabels,
} from '../../../../shared/components/editor-shell/editor-shell';
import {
  FaqStep,
  IdentityStep,
  InfoStep,
  OfferStep,
  SeoStep,
  SectorsStep,
  ToolsStep,
  UnitsStep,
} from './steps/product-steps';
import { PRODUCT_STEPS } from '../../constants/product-steps';
import {
  PRODUCT_META_KEYWORD_MAX,
  PRODUCT_SEO_DESCRIPTION_MAX,
  PRODUCT_SHORT_DESCRIPTION_MAX,
} from '../../constants/product-limits';
import {
  blankProduct,
  readLocale,
  type LocaleText,
  type Product,
} from '../../models/product.model';
import {
  draftAddFaq,
  draftAddMedia,
  draftAddPoint,
  draftAddSector,
  draftAddStat,
  draftAddUnit,
  draftAddUnitPoint,
  draftClearCover,
  draftClearMediaImage,
  draftClearPointImage,
  draftClearSectorImage,
  draftClearSolutionImage,
  draftClearStatImage,
  draftClearUnitImage,
  draftClearUnitPointImage,
  draftRemoveFaq,
  draftRemoveMedia,
  draftRemovePoint,
  draftRemoveSector,
  draftRemoveStat,
  draftRemoveUnit,
  draftRemoveUnitPoint,
  draftSetCover,
  draftSetCoverText,
  draftSetFaq,
  draftSetLocaleField,
  draftSetMediaImage,
  draftSetMediaText,
  draftSetPointField,
  draftSetPointImage,
  draftSetSectorImage,
  draftSetSeo,
  draftSetSolutionField,
  draftSetSolutionImage,
  draftSetStat,
  draftSetStatImage,
  draftSetUnit,
  draftSetUnitImage,
  draftSetUnitPoint,
  draftSetUnitPointImage,
  type ProductMediaList,
  type ProductPointList,
} from '../../utils/product-draft';
import {
  clearServerErrorPaths,
  clearServerErrorPrefix,
  faqAnswerErrorMessage,
  faqQuestionErrorMessage,
  firstFieldErrorMessage,
  highlightTitleErrorMessage,
  identityTitleErrorMessage,
  integrationImageErrorMessage,
  isSectorArabicImageInvalid,
  keywordsErrorMessage,
  nameErrorMessage,
  pointTitleBodyErrorMessage,
  sectorImageErrorMessage,
  serverErrorMessage,
  serverErrorPrefixMessage,
  slugErrorMessage,
  statTitleErrorMessage,
  statValueErrorMessage,
  summaryErrorMessage,
  toolTitleBodyErrorMessage,
  unitTitleErrorMessage,
  workflowStepBodyErrorMessage,
  workflowStepTitleErrorMessage,
} from '../../utils/product-errors';
import {
  isValidMetaKeywords,
  isValidProductSlug,
  isValidShortDescription,
  longestProductKeywordLength,
  splitProductKeywords,
} from '../../utils/product-field-rules';
import {
  createModeEditorState,
  editLoadSuccessState,
  type ProductEditorLoadState,
} from '../../utils/product-editor-load';
import {
  decideNextStep,
  decidePreviousStep,
  decideSelectStep,
  productWorkflowStepsValid,
  type ProductEditorNavDecision,
  type ProductEditorNavInput,
} from '../../utils/product-editor-navigation';
import {
  evaluateProductPersist,
  resolveServerErrorFocus,
} from '../../utils/product-editor-persist';
import { isApiError, loadFailureStatus, type FieldErrors } from '../../../../core/http/api-error';
import { watchBilingualModelErrors } from '../../../../shared/utils/bilingual-errors';
import { IDENTITY_STEP_INDEX, SEO_STEP_INDEX } from '../../constants/product-steps';
import { ObjectUrls, blobUrls } from '../../../../shared/components/product-upload/object-urls';
import { ProductsService } from '../../services/products.service';

const POINT_LIST_API_KEY: Record<ProductPointList, string> = {
  features: 'features',
  challenges: 'challenges',
  offer: 'offerings',
  results: 'results',
  steps: 'workflow_steps',
  highlights: 'reasons',
};

const MEDIA_LIST_API_KEY: Record<ProductMediaList, string> = {
  tools: 'advantages',
  integrations: 'integrations',
  identity: 'identity_items',
};

@Component({
  selector: 'app-product-editor',
  imports: [
    ConfirmDialog,
    EditorShell,
    InfoStep,
    SectorsStep,
    OfferStep,
    ToolsStep,
    UnitsStep,
    IdentityStep,
    FaqStep,
    SeoStep,
  ],
  templateUrl: './product-editor.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:beforeunload)': 'warnBeforeUnload($event)',
  },
})
export class ProductEditor {
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly api = inject(ProductsService);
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
  readonly steps = PRODUCT_STEPS;
  readonly locale = signal<AppLanguage>(this.lang.language());
  readonly step = signal(0);

  readonly passed = signal(-1);
  readonly draft = signal<Product>(blankProduct());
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
  readonly slugInvalid = computed(
    () => !isValidProductSlug(readLocale(this.draft().seo.slug, this.locale())),
  );
  readonly summaryMax = PRODUCT_SHORT_DESCRIPTION_MAX;
  readonly descriptionMax = PRODUCT_SEO_DESCRIPTION_MAX;
  readonly summaryInvalid = computed(
    () => !isValidShortDescription(readLocale(this.draft().summary, this.locale())),
  );
  readonly keywordsMax = PRODUCT_META_KEYWORD_MAX;
  readonly keywordsLongest = computed(() =>
    longestProductKeywordLength(readLocale(this.draft().seo.keywords, this.locale())),
  );
  readonly keywordsInvalid = computed(
    () => !isValidMetaKeywords(readLocale(this.draft().seo.keywords, this.locale())),
  );
  readonly serverErrors = signal<FieldErrors>({});
  private readonly reload = signal(0);
  private readonly baseline = signal<Product | null>(null);
  private readonly pristine = signal<Product | null>(null);
  private leaving = false;
  private undoing = false;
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
      this.auth.hasPermission('products.delete')
    );
  });

  async remove(): Promise<void> {
    const id = this.id();
    if (this.mode() !== 'edit' || !id || this.saving()) {
      return;
    }
    const accepted = await this.confirm().ask({
      title: this.ui('product.deleteTitle'),
      message: this.ui('product.deleteMessage'),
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
          this.messages.add({ severity: 'success', summary: this.ui('product.deleted') });
          this.leaveForList();
        },
        error: () => {
          this.messages.add({ severity: 'error', summary: this.ui('common.error') });
        },
      });
  }

  readonly stepId = computed(() => PRODUCT_STEPS[this.step()].id);
  readonly wizardSteps = computed(() =>
    this.steps.map((item) => ({
      id: item.id,
      label: this.ui(item.labelKey),
      labelKey: item.labelKey,
    })),
  );
  readonly shellLabels = computed<EditorShellLabels>(() => ({
    saveDraft: this.ui('product.saveDraft'),
    publish: this.ui('product.publish'),
    unpublish: this.ui('product.unpublish'),
    save: this.ui(this.mode() === 'edit' ? 'common.saveChanges' : 'common.save'),
    remove: this.ui('about.delete'),
    undo: this.ui('product.undo'),
    next: this.ui('product.next'),
    previous: this.ui('product.previous'),
    finish: this.ui('product.finish'),
    loading: this.ui('common.loading'),
    missing: this.ui('product.notFound'),
    error: this.ui('common.error'),
  }));
  readonly lastStep = computed(() => this.step() === PRODUCT_STEPS.length - 1);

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
            map((product) => ({ failed: false as const, product })),
            catchError((error: unknown) => of({ failed: true as const, product: null, error })),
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
        if (!result.product) {
          this.status.set('missing');
          return;
        }
        this.applyLoadState(editLoadSuccessState(result.product));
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
    const draft = this.draft();
    const stepId = PRODUCT_STEPS[this.step()]?.id;
    if (stepId === 'info') {
      return !draft.name[language].trim() || !isValidShortDescription(draft.summary[language]);
    }
    if (stepId === 'identity') {
      return language === 'ar' && !productWorkflowStepsValid(draft);
    }
    if (stepId === 'seo') {
      return (
        !isValidProductSlug(draft.seo.slug[language]) ||
        !isValidMetaKeywords(draft.seo.keywords[language])
      );
    }
    return false;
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

  unitName(index: number): string {
    return `${this.copy('product.unitItem')} ${this.ordinal('product.unitOrder', index)}`;
  }

  stepName(index: number): string {
    return `${this.copy('product.stepItem')} ${this.ordinal('product.stepOrder', index)}`;
  }

  private ordinal(prefix: 'product.unitOrder' | 'product.stepOrder', index: number): string {
    return this.lang.lookup(`${prefix}.${index + 1}`, this.locale()) ?? `${index + 1}`;
  }

  async undo(): Promise<void> {
    const baseline = this.baseline();
    if (this.undoing || this.mode() !== 'edit' || !baseline || this.saving() || !this.dirty()) {
      return;
    }
    this.undoing = true;
    try {
      const accepted = await this.confirm().ask({
        title: this.ui('product.undoTitle'),
        message: this.ui('product.undoMessage'),
        confirmLabel: this.ui('product.undoConfirm'),
        cancelLabel: this.ui('common.cancel'),
        danger: true,
      });
      if (!accepted || this.saving() || !this.dirty()) {
        return;
      }
      const current = this.draft();
      const restored = structuredClone(baseline);
      const kept = blobUrls(restored);
      const stale = [...blobUrls(current)].filter((url) => !kept.has(url));
      this.draft.set(restored);
      this.pristine.set(restored);
      this.objectUrls.abandon(stale);
      this.nameError.set(false);
      this.serverErrors.set({});
      this.messages.add({ severity: 'info', summary: this.ui('product.undone') });
    } finally {
      this.undoing = false;
    }
  }

  async canLeave(): Promise<boolean> {
    if (this.leaving || !this.dirty()) {
      return true;
    }
    return this.confirm().ask({
      title: this.ui('product.leaveTitle'),
      message: this.ui('product.leaveMessage'),
      confirmLabel: this.ui('product.leaveConfirm'),
      cancelLabel: this.ui('common.cancel'),
      danger: true,
    });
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
      title: this.ui('product.draftConfirmTitle'),
      message: this.ui('product.draftConfirmMessage'),
      confirmLabel: this.ui('common.save'),
      cancelLabel: this.ui('common.cancel'),
      neutral: true,
    });
    if (accepted) {
      this.saveDraft();
    }
  }

  saveDraft(): void {
    this.persist(false, 'product.draftSaved', this.mode() === 'create');
  }

  finish(): void {
    if (this.mode() === 'edit') {
      this.persist(this.draft().published, 'product.saved', true);
      return;
    }
    this.persist(true, 'product.saved', true);
  }

  updatePublished(published: boolean): void {
    this.persist(published, published ? 'product.saved' : 'product.draftSaved', false);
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
      this.dropServerErrors(`short_description.${language}`, `description.${language}`);
    }
  }

  setPoint(list: ProductPointList, index: number, field: 'title' | 'body', event: Event): void {
    const value = this.read(event);
    if (value === undefined) {
      return;
    }
    const language = this.locale();
    this.draft.update((current) =>
      draftSetPointField(current, list, index, field, language, value),
    );
    const apiField = field === 'body' ? 'short_description' : 'title';
    this.dropServerErrors(`${POINT_LIST_API_KEY[list]}.${index}.${apiField}.${language}`);
  }

  addPoint(list: ProductPointList): void {
    this.draft.update((current) => draftAddPoint(current, list));
  }

  removePoint(list: ProductPointList, index: number): void {
    this.draft.update((current) => draftRemovePoint(current, list, index));
  }

  setPointImage(list: ProductPointList, index: number, file: { name: string; url: string }): void {
    const language = this.locale();
    this.draft.update((current) => draftSetPointImage(current, list, index, language, file));
  }

  clearPointImage(list: ProductPointList, index: number): void {
    const language = this.locale();
    this.draft.update((current) => draftClearPointImage(current, list, index, language));
  }

  setMediaText(list: ProductMediaList, index: number, field: 'title' | 'body', event: Event): void {
    const value = this.read(event);
    if (value === undefined) {
      return;
    }
    const language = this.locale();
    this.draft.update((current) => draftSetMediaText(current, list, index, field, language, value));
    const apiField = field === 'body' ? 'short_description' : 'title';
    this.dropServerErrors(`${MEDIA_LIST_API_KEY[list]}.${index}.${apiField}.${language}`);
  }

  setMediaImage(list: ProductMediaList, index: number, file: { name: string; url: string }): void {
    const language = this.locale();
    this.draft.update((current) => draftSetMediaImage(current, list, index, language, file));
    this.dropMediaImageErrors(list, index);
  }

  clearMediaImage(list: ProductMediaList, index: number): void {
    const language = this.locale();
    this.draft.update((current) => draftClearMediaImage(current, list, index, language));
    this.dropMediaImageErrors(list, index);
  }

  addMedia(list: ProductMediaList): void {
    this.draft.update((current) => draftAddMedia(current, list));
  }

  removeMedia(list: ProductMediaList, index: number): void {
    this.draft.update((current) => draftRemoveMedia(current, list, index));
  }

  addSector(): void {
    this.draft.update((current) => draftAddSector(current));
  }

  removeSector(index: number): void {
    this.draft.update((current) => draftRemoveSector(current, index));
  }

  setSectorImage(
    index: number,
    file: { name: string; url: string },
    language: AppLanguage = this.locale(),
  ): void {
    this.draft.update((current) => draftSetSectorImage(current, index, language, file));
    this.dropServerErrors(`sectors.${index}.image.${language}`);
  }

  clearSectorImage(index: number, language: AppLanguage = this.locale()): void {
    this.draft.update((current) => draftClearSectorImage(current, index, language));
    this.dropServerErrors(`sectors.${index}.image.${language}`);
  }

  sectorArabicImageInvalid(index: number): boolean {
    return isSectorArabicImageInvalid(this.draft(), index);
  }

  sectorImageError(index: number): string {
    return sectorImageErrorMessage(this.draft(), index, this.serverErrors(), (key) =>
      this.copy(key),
    );
  }

  workflowStepTitleError(index: number): string {
    return workflowStepTitleErrorMessage(
      this.draft(),
      index,
      this.locale(),
      this.serverErrors(),
      (key) => this.copy(key),
    );
  }

  workflowStepBodyError(index: number): string {
    return workflowStepBodyErrorMessage(
      this.draft(),
      index,
      this.locale(),
      this.serverErrors(),
      (key) => this.copy(key),
    );
  }

  featureTitleError(index: number): string {
    return this.pointError('features', index, 'title');
  }

  featureBodyError(index: number): string {
    return this.pointError('features', index, 'body');
  }

  challengeTitleError(index: number): string {
    return this.pointError('challenges', index, 'title');
  }

  challengeBodyError(index: number): string {
    return this.pointError('challenges', index, 'body');
  }

  offerTitleError(index: number): string {
    return this.pointError('offer', index, 'title');
  }

  offerBodyError(index: number): string {
    return this.pointError('offer', index, 'body');
  }

  resultTitleError(index: number): string {
    return this.pointError('results', index, 'title');
  }

  resultBodyError(index: number): string {
    return this.pointError('results', index, 'body');
  }

  toolTitleError(index: number): string {
    return toolTitleBodyErrorMessage(
      this.draft(),
      index,
      'title',
      this.locale(),
      this.serverErrors(),
      (key) => this.copy(key),
    );
  }

  toolBodyError(index: number): string {
    return toolTitleBodyErrorMessage(
      this.draft(),
      index,
      'body',
      this.locale(),
      this.serverErrors(),
      (key) => this.copy(key),
    );
  }

  integrationImageError(index: number): string {
    return integrationImageErrorMessage(this.draft(), index, this.serverErrors(), (key) =>
      this.copy(key),
    );
  }

  unitTitleError(index: number): string {
    return unitTitleErrorMessage(this.draft(), index, this.locale(), this.serverErrors(), (key) =>
      this.copy(key),
    );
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

  highlightTitleError(index: number): string {
    return highlightTitleErrorMessage(
      this.draft(),
      index,
      this.locale(),
      this.serverErrors(),
      (key) => this.copy(key),
    );
  }

  faqQuestionError(index: number): string {
    return faqQuestionErrorMessage(this.draft(), index, this.locale(), this.serverErrors(), (key) =>
      this.copy(key),
    );
  }

  faqAnswerError(index: number): string {
    return faqAnswerErrorMessage(this.draft(), index, this.locale(), this.serverErrors(), (key) =>
      this.copy(key),
    );
  }

  statTitleError(index: number): string {
    return statTitleErrorMessage(this.draft(), index, this.locale(), this.serverErrors(), (key) =>
      this.copy(key),
    );
  }

  statValueError(index: number): string {
    return statValueErrorMessage(this.draft(), index, this.locale(), this.serverErrors(), (key) =>
      this.copy(key),
    );
  }

  slugErrorText(): string {
    return slugErrorMessage(this.slugInvalid(), this.serverErrors(), (key) => this.copy(key));
  }

  summaryErrorText(): string {
    return summaryErrorMessage(this.summaryInvalid(), this.locale(), this.serverErrors(), (key) =>
      this.copy(key),
    );
  }

  keywordsErrorText(): string {
    return keywordsErrorMessage(this.keywordsInvalid(), this.locale(), this.serverErrors(), (key) =>
      this.copy(key),
    );
  }

  nameErrorText(): string {
    return nameErrorMessage(this.nameError(), this.locale(), this.serverErrors(), (key) =>
      this.copy(key),
    );
  }

  private pointError(
    list: 'features' | 'challenges' | 'offer' | 'results',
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

  serverField(path: string): string {
    return serverErrorMessage(this.serverErrors(), path);
  }

  serverFieldPrefix(prefix: string): string {
    return serverErrorPrefixMessage(this.serverErrors(), prefix);
  }

  setSingle(_key: 'solution', field: 'title' | 'body', event: Event): void {
    const value = this.read(event);
    if (value === undefined) {
      return;
    }
    const language = this.locale();
    this.draft.update((current) => draftSetSolutionField(current, field, language, value));
  }

  setSingleImage(_key: 'solution', file: { name: string; url: string }): void {
    const language = this.locale();
    this.draft.update((current) => draftSetSolutionImage(current, language, file));
  }

  clearSingleImage(_key: 'solution'): void {
    const language = this.locale();
    this.draft.update((current) => draftClearSolutionImage(current, language));
  }

  setCover(kind: 'cover' | 'thumb', file: { name: string; url: string }): void {
    const language = this.locale();
    this.draft.update((current) => draftSetCover(current, kind, language, file));
  }

  clearCover(kind: 'cover' | 'thumb'): void {
    const language = this.locale();
    this.draft.update((current) => draftClearCover(current, kind, language));
  }

  setCoverText(key: 'coverTitle' | 'coverAlt' | 'thumbTitle' | 'thumbAlt', event: Event): void {
    const value = this.read(event);
    if (value === undefined) {
      return;
    }
    const language = this.locale();
    this.draft.update((current) => draftSetCoverText(current, key, language, value));
  }

  setStat(index: number, field: 'value' | 'label' | 'body', event: Event): void {
    const value = this.read(event);
    if (value === undefined) {
      return;
    }
    const language = this.locale();
    if (field === 'value') {
      this.dropServerErrors(`stats.${index}.value.${language}`);
    } else if (field === 'label') {
      this.dropServerErrors(`stats.${index}.title.${language}`);
    }
    this.draft.update((current) => draftSetStat(current, index, field, language, value));
  }

  setStatImage(index: number, file: { name: string; url: string }): void {
    const language = this.locale();
    this.draft.update((current) => draftSetStatImage(current, index, language, file));
  }

  clearStatImage(index: number): void {
    const language = this.locale();
    this.draft.update((current) => draftClearStatImage(current, index, language));
  }

  addStat(): void {
    this.draft.update((current) => draftAddStat(current));
  }

  removeStat(index: number): void {
    this.draft.update((current) => draftRemoveStat(current, index));
  }

  setUnit(index: number, field: 'title' | 'body', event: Event): void {
    const value = this.read(event);
    if (value === undefined) {
      return;
    }
    const language = this.locale();
    this.draft.update((current) => draftSetUnit(current, index, field, language, value));
    const apiField = field === 'body' ? 'short_description' : 'title';
    this.dropServerErrors(`modules.${index}.${apiField}.${language}`);
  }

  setUnitImage(index: number, file: { name: string; url: string }): void {
    const language = this.locale();
    this.draft.update((current) => draftSetUnitImage(current, index, language, file));
  }

  clearUnitImage(index: number): void {
    const language = this.locale();
    this.draft.update((current) => draftClearUnitImage(current, index, language));
  }

  setUnitPoint(unitIndex: number, pointIndex: number, field: 'title' | 'body', event: Event): void {
    const value = this.read(event);
    if (value === undefined) {
      return;
    }
    const language = this.locale();
    this.draft.update((current) =>
      draftSetUnitPoint(current, unitIndex, pointIndex, field, language, value),
    );
  }

  setUnitPointImage(
    unitIndex: number,
    pointIndex: number,
    file: { name: string; url: string },
  ): void {
    const language = this.locale();
    this.draft.update((current) =>
      draftSetUnitPointImage(current, unitIndex, pointIndex, language, file),
    );
  }

  clearUnitPointImage(unitIndex: number, pointIndex: number): void {
    const language = this.locale();
    this.draft.update((current) =>
      draftClearUnitPointImage(current, unitIndex, pointIndex, language),
    );
  }

  addUnit(): void {
    this.draft.update((current) => draftAddUnit(current));
  }

  removeUnit(index: number): void {
    this.draft.update((current) => draftRemoveUnit(current, index));
  }

  removeUnitPoint(unitIndex: number, pointIndex: number): void {
    this.draft.update((current) => draftRemoveUnitPoint(current, unitIndex, pointIndex));
  }

  addUnitPoint(unitIndex: number): void {
    this.draft.update((current) => draftAddUnitPoint(current, unitIndex));
  }

  setFaq(index: number, field: 'question' | 'answer', event: Event): void {
    const value = this.read(event);
    if (value === undefined) {
      return;
    }
    const language = this.locale();
    this.draft.update((current) => draftSetFaq(current, index, field, language, value));
    this.dropServerErrors(`faqs.${index}.${field}.${language}`);
  }

  addFaq(): void {
    this.draft.update((current) => draftAddFaq(current));
  }

  removeFaq(index: number): void {
    this.draft.update((current) => draftRemoveFaq(current, index));
  }

  keywordChips(): string[] {
    return splitProductKeywords(readLocale(this.draft().seo.keywords, this.locale()));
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
    const added = splitProductKeywords(input.value);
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

  setSeo(field: keyof Product['seo'], event: Event): void {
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

  private persist(
    published: boolean,
    message: 'product.saved' | 'product.draftSaved',
    leave: boolean,
  ): void {
    const evaluation = evaluateProductPersist(this.draft(), published, {
      saving: this.saving(),
      status: this.status(),
    });
    switch (evaluation.kind) {
      case 'busy':
        return;
      case 'nameError':
        this.nameError.set(true);
        this.step.set(evaluation.step);
        return;
      case 'summaryInvalid':
        if (evaluation.locale) {
          this.useLocale(evaluation.locale);
        }
        this.step.set(evaluation.step);
        return;
      case 'repeaterInvalid':
        if (evaluation.preferAr) {
          this.useLocale('ar');
        }
        this.step.set(evaluation.step);
        return;
      case 'seoInvalid':
        if (evaluation.locale) {
          this.useLocale(evaluation.locale);
        }
        this.step.set(evaluation.step);
        return;
      case 'ready':
        break;
    }

    const previous = this.draft();
    const current = evaluation.product;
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
            this.leaveForList();
          }
        },
        error: (error: unknown) => {
          if (isApiError(error) && error.kind === 'validation') {
            this.applyServerErrors(error.fieldErrors);
            const uploadFailed = 'file' in error.fieldErrors || 'type' in error.fieldErrors;
            if (uploadFailed || Object.keys(error.fieldErrors).length === 0) {
              this.messages.add({
                severity: 'error',
                summary:
                  error.serverMessage ||
                  firstFieldErrorMessage(error.fieldErrors) ||
                  this.lang.t('common.error'),
              });
            }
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

  private dropMediaImageErrors(list: ProductMediaList, index: number): void {
    if (list === 'integrations') {
      this.dropServerErrors(`integrations.${index}.image`);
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

  private navInput(): ProductEditorNavInput {
    return {
      mode: this.mode() === 'edit' ? 'edit' : 'create',
      saving: this.saving(),
      step: this.step(),
      draft: this.draft(),
    };
  }

  private applyNavDecision(decision: ProductEditorNavDecision): void {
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
        void this.router.navigate(['/products']);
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
    void this.router.navigate(['/products']).then(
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

  private markSaved(product: Product): void {
    this.baseline.set(structuredClone(product));
    this.pristine.set(product);
  }

  private applyLoadState(state: ProductEditorLoadState): void {
    this.draft.set(state.draft);
    this.markSaved(state.draft);
    this.step.set(state.step);
    this.passed.set(state.passed);
    this.nameError.set(state.nameError);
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
