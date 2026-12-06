import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { revealInvalid } from '../../../../shared/utils/bilingual-errors';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { forkJoin } from 'rxjs';

import type { AppLanguage } from '../../../../core/i18n/language';
import { AuthService } from '../../../../core/auth/auth.service';
import { apiFailureMessage, loadFailureStatus } from '../../../../core/http/api-error';
import { NetworkStatusService } from '../../../../core/services/network-status.service';
import { LanguageService } from '../../../../core/services/language.service';
import { AppButton } from '../../../../shared/components/app-button/app-button';
import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { Modal } from '../../../../shared/components/modal/modal';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { PageTabs, type PageTab } from '../../../../shared/components/page-tabs/page-tabs';
import { StateView } from '../../../../shared/components/state-view/state-view';
import { CategoryForm } from '../../../../shared/components/category-form/category-form';
import { HasPermissionDirective } from '../../../../shared/directives/has-permission.directive';
import { toIsoDate } from '../../../../shared/utils/date';
import type { FaqCategory, FaqCategoryId, FaqItem } from '../../models/faq.model';
import { FaqService } from '../../services/faq.service';
import { FaqCategoriesPanel } from './components/faq-categories-panel/faq-categories-panel';
import { FaqEditorForm } from './components/faq-editor-form/faq-editor-form';
import { FaqQuestionsPanel } from './components/faq-questions-panel/faq-questions-panel';

type LoadState = 'loading' | 'ready' | 'error' | 'offline';
type BoardTab = 'questions' | 'categories';
type EditorMode = 'create' | 'edit' | 'create-category' | 'edit-category' | null;

@Component({
  selector: 'app-faq-board',
  imports: [
    AppButton,
    ConfirmDialog,
    FaqCategoriesPanel,
    CategoryForm,
    FaqEditorForm,
    FaqQuestionsPanel,
    Modal,
    PageHeader,
    PageTabs,
    StateView,
    HasPermissionDirective,
  ],
  templateUrl: './faq-board.html',
  styleUrl: './faq-board.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FaqBoard {
  private readonly api = inject(FaqService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly network = inject(NetworkStatusService);
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly confirm = viewChild.required(ConfirmDialog);
  readonly lang = inject(LanguageService);

  readonly state = signal<LoadState>('loading');
  readonly saving = signal(false);
  readonly items = signal<FaqItem[]>([]);
  readonly categories = signal<FaqCategory[]>([]);
  readonly tab = signal<BoardTab>('questions');
  readonly editor = signal<EditorMode>(null);
  readonly selected = signal<FaqItem | null>(null);
  readonly selectedCategory = signal<FaqCategory | null>(null);

  readonly form = this.fb.nonNullable.group({
    questionAr: ['', Validators.required],
    questionEn: ['', Validators.required],
    answerAr: ['', Validators.required],
    answerEn: ['', Validators.required],
    categoryId: this.fb.nonNullable.control<FaqCategoryId>('', Validators.required),
    order: this.fb.nonNullable.control(1, [Validators.required, Validators.min(1)]),
    published: this.fb.nonNullable.control(true),
  });

  readonly categoryForm = this.fb.nonNullable.group({
    nameAr: ['', Validators.required],
    nameEn: ['', Validators.required],
    published: this.fb.nonNullable.control(true),
  });

  readonly tabs = computed<readonly PageTab[]>(() => {
    this.lang.language();
    return [
      { id: 'questions', labelKey: 'faq.questionsTab', icon: 'pi pi-question-circle' },
      { id: 'categories', labelKey: 'faq.categoriesTab', icon: 'pi pi-th-large' },
    ];
  });

  readonly pageTitle = computed(() => {
    this.lang.language();
    return this.lang.t(this.tab() === 'categories' ? 'faq.categoriesTitle' : 'nav.faq');
  });

  readonly pageSubtitle = computed(() => {
    this.lang.language();
    return this.lang.t(this.tab() === 'categories' ? 'faq.categoriesSubtitle' : 'faq.subtitle');
  });

  readonly addLabel = computed(() => {
    this.lang.language();
    return this.lang.t(this.tab() === 'categories' ? 'faq.addCategory' : 'faq.add');
  });

  readonly canUpdate = computed(() => {
    const session = this.auth.session();
    return !!session?.profileLoaded && this.auth.hasPermission('help_support.update');
  });
  readonly canDelete = computed(() => {
    const session = this.auth.session();
    return !!session?.profileLoaded && this.auth.hasPermission('help_support.delete');
  });

  readonly categoryOptions = computed(() => {
    this.lang.language();
    const locale = this.lang.language();
    return this.categories().map((category) => ({
      value: category.id,
      label: category.name[locale] || category.name.ar || category.name.en,
    }));
  });

  readonly editorLocale = signal<AppLanguage>(this.lang.language());

  readonly editorTitle = computed(() => {
    switch (this.editor()) {
      case 'create':
        return this.lang.t('faq.createTitle');
      case 'edit':
        return this.lang.t('faq.editTitle');
      case 'create-category':
        return this.lang.t('faq.createCategoryTitle');
      case 'edit-category':
        return this.lang.t('faq.editCategoryTitle');
      default:
        return '';
    }
  });

  readonly editorIcon = computed(() => {
    const mode = this.editor();
    if (mode === 'edit' || mode === 'edit-category') {
      return 'pi pi-pencil';
    }
    if (mode === 'create-category') {
      return 'pi pi-th-large';
    }
    return 'pi pi-plus';
  });

  readonly editorSaveLabel = computed(() => {
    const mode = this.editor();
    if (mode === 'create') {
      return this.lang.t('faq.addQuestion');
    }
    if (mode === 'create-category') {
      return this.lang.t('faq.addCategoryAction');
    }
    if (mode === 'edit-category') {
      return this.lang.t('faq.saveCategory');
    }
    return this.lang.t('common.saveChanges');
  });

  readonly editorSaveIcon = computed(() =>
    this.editor() === 'create' || this.editor() === 'create-category' ? 'pi pi-plus' : 'pi pi-save',
  );

  readonly editorSaveIconPos = computed<'start' | 'end'>(() =>
    this.editor() === 'create' || this.editor() === 'create-category' ? 'end' : 'start',
  );

  constructor() {
    this.load();
  }

  protected setTab(value: string | number | undefined): void {
    if (value === 'questions' || value === 'categories') {
      this.tab.set(value);
    }
  }

  protected openCreate(): void {
    this.editorLocale.set(this.lang.language());
    if (this.tab() === 'categories') {
      this.openCreateCategory();
      return;
    }
    this.selected.set(null);
    this.selectedCategory.set(null);
    this.form.reset({
      questionAr: '',
      questionEn: '',
      answerAr: '',
      answerEn: '',
      categoryId: this.defaultCategoryId(),
      order: this.items().length + 1,
      published: true,
    });
    this.editor.set('create');
  }

  protected openEdit(item: FaqItem): void {
    this.editorLocale.set(this.lang.language());
    this.selected.set(item);
    this.selectedCategory.set(null);
    this.form.reset({
      questionAr: item.question.ar,
      questionEn: item.question.en,
      answerAr: item.answer.ar,
      answerEn: item.answer.en,
      categoryId: item.categoryId,
      order: item.order,
      published: item.published,
    });
    this.editor.set('edit');
  }

  protected openCreateCategory(): void {
    this.editorLocale.set(this.lang.language());
    this.selected.set(null);
    this.selectedCategory.set(null);
    this.categoryForm.reset({
      nameAr: '',
      nameEn: '',
      published: false,
    });
    this.editor.set('create-category');
  }

  protected openEditCategory(category: FaqCategory): void {
    this.editorLocale.set(this.lang.language());
    this.selected.set(null);
    this.selectedCategory.set(category);
    this.categoryForm.reset({
      nameAr: category.name.ar,
      nameEn: category.name.en,
      published: category.published,
    });
    this.editor.set('edit-category');
  }

  protected setEditorVisible(open: boolean): void {
    if (!open) {
      this.closeEditor();
    }
  }

  protected closeEditor(): void {
    this.editor.set(null);
    this.selected.set(null);
    this.selectedCategory.set(null);
  }

  protected save(): void {
    const mode = this.editor();
    if (mode === 'create-category' || mode === 'edit-category') {
      this.saveCategory();
      return;
    }
    if (this.form.invalid) {
      revealInvalid(this.form);
      return;
    }
    if (this.saving()) {
      return;
    }
    const raw = this.form.getRawValue();
    const draft = {
      question: { ar: raw.questionAr.trim(), en: raw.questionEn.trim() },
      answer: { ar: raw.answerAr.trim(), en: raw.answerEn.trim() },
      categoryId: raw.categoryId,
      order: raw.order,
      published: raw.published,
      updatedAt: toIsoDate(new Date()),
    };
    const current = this.selected();
    const request = current ? this.api.update(current.id, draft) : this.api.create(draft);
    this.saving.set(true);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (item) => {
        this.saving.set(false);
        this.items.update((list) => {
          const exists = list.some((row) => row.id === item.id);
          return exists ? list.map((row) => (row.id === item.id ? item : row)) : [item, ...list];
        });
        this.closeEditor();
        this.messages.add({
          severity: 'success',
          summary: this.lang.t(current ? 'faq.updated' : 'faq.created'),
        });
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected setPublished(item: FaqItem, published: boolean): void {
    if (item.published === published || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.api
      .setPublished(item.id, published)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (next) => {
          this.saving.set(false);
          this.items.update((list) => list.map((row) => (row.id === next.id ? next : row)));
        },
        error: (error: unknown) => this.fail(error),
      });
  }

  protected setCategoryPublished(category: FaqCategory, published: boolean): void {
    if (category.published === published || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.api
      .setCategoryPublished(category.id, published)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (next) => {
          this.saving.set(false);
          this.categories.update((list) => list.map((row) => (row.id === next.id ? next : row)));
        },
        error: (error: unknown) => this.fail(error),
      });
  }

  protected async remove(item: FaqItem): Promise<void> {
    const accepted = await this.confirm().ask({
      title: this.lang.t('faq.deleteTitle'),
      message: this.lang.t('faq.deleteMessage'),
      confirmLabel: this.lang.t('faq.delete'),
      cancelLabel: this.lang.t('common.cancel'),
      danger: true,
    });
    if (!accepted) {
      return;
    }
    this.api
      .remove(item.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.items.update((list) => list.filter((row) => row.id !== item.id));
          this.messages.add({ severity: 'success', summary: this.lang.t('faq.deleted') });
        },
        error: (error: unknown) => this.fail(error),
      });
  }

  protected async removeCategory(category: FaqCategory): Promise<void> {
    const accepted = await this.confirm().ask({
      title: this.lang.t('faq.deleteCategoryTitle'),
      message: this.lang.t('faq.deleteCategoryMessage'),
      confirmLabel: this.lang.t('faq.delete'),
      cancelLabel: this.lang.t('common.cancel'),
      danger: true,
    });
    if (!accepted) {
      return;
    }
    this.api
      .removeCategory(category.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.categories.update((list) => list.filter((row) => row.id !== category.id));
          this.items.update((list) => list.filter((row) => row.categoryId !== category.id));
          this.messages.add({ severity: 'success', summary: this.lang.t('faq.categoryDeleted') });
        },
        error: (error: unknown) => this.fail(error),
      });
  }

  protected reload(): void {
    this.load();
  }

  private saveCategory(): void {
    if (this.categoryForm.invalid) {
      revealInvalid(this.categoryForm);
      return;
    }
    if (this.saving()) {
      return;
    }
    const raw = this.categoryForm.getRawValue();
    const current = this.selectedCategory();
    const draft = {
      name: { ar: raw.nameAr.trim(), en: raw.nameEn.trim() },
      order: current?.order ?? this.categories().length + 1,
      published: raw.published,
      code: current?.code ?? `${Math.floor(100000 + Math.random() * 900000)}`,
      createdAt: current?.createdAt ?? toIsoDate(new Date()),
    };
    const request = current
      ? this.api.updateCategory(current.id, draft)
      : this.api.createCategory(draft);
    this.saving.set(true);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (category) => {
        this.saving.set(false);
        this.categories.update((list) => {
          const exists = list.some((row) => row.id === category.id);
          return exists
            ? list.map((row) => (row.id === category.id ? category : row))
            : [...list, category];
        });
        this.closeEditor();
        this.messages.add({
          severity: 'success',
          summary: this.lang.t(current ? 'faq.categoryUpdated' : 'faq.categoryCreated'),
        });
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  private load(): void {
    this.state.set('loading');

    forkJoin({
      categories: this.api.listCategories(),
      items: this.api.list(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ categories, items }) => {
          this.categories.set(categories);
          this.items.set(items);
          this.state.set('ready');
        },
        error: (error: unknown) => this.state.set(loadFailureStatus(error, this.network.online())),
      });
  }

  private defaultCategoryId(): FaqCategoryId {
    return this.categories()[0]?.id ?? '';
  }

  private fail(error?: unknown): void {
    this.saving.set(false);
    this.messages.add({
      severity: 'error',
      summary: apiFailureMessage(error, this.lang.t('common.error')),
    });
  }
}
