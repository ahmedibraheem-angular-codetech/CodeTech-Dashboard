import { DestroyRef, Injectable, Injector, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { PrimeNG } from 'primeng/config';

import { PRIMENG_AR } from '../i18n/primeng-locale';
import { TRANSLATIONS, type AppLanguage } from '../i18n/translations';

const STORAGE_KEY = 'codetech.language';

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly primeng = inject(PrimeNG);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly primengEnglish = { ...this.primeng.translation };
  readonly language = signal<AppLanguage>(this.read());

  constructor() {
    this.apply();
  }

  t(key: string): string {
    return this.lookup(key, this.language()) ?? key;
  }

  lookup(key: string, language: AppLanguage): string | undefined {
    return TRANSLATIONS[key]?.[language];
  }

  set(language: AppLanguage): void {
    const changed = this.language() !== language;
    this.language.set(language);
    this.persist(language);
    this.apply();
    if (changed) {
      setTimeout(() => {
        if (this.destroyRef.destroyed) {
          return;
        }
        const router = this.injector.get(Router, null);
        if (router) {
          void router.navigateByUrl(router.url, { replaceUrl: true });
        }
      });
    }
  }

  toggle(): void {
    this.set(this.language() === 'ar' ? 'en' : 'ar');
  }

  apply(): void {
    const language = this.language();
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    this.primeng.setTranslation(
      language === 'ar'
        ? { ...PRIMENG_AR, aria: { ...this.primengEnglish.aria, ...PRIMENG_AR.aria } }
        : this.primengEnglish,
    );
  }

  private read(): AppLanguage {
    const stored = this.storageGet();
    return stored === 'en' ? 'en' : 'ar';
  }

  private persist(language: AppLanguage): void {
    this.storageSet(language);
  }

  private storageGet(): string | null {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  }

  private storageSet(value: string): void {
    try {
      localStorage.setItem(STORAGE_KEY, value);
    // eslint-disable-next-line no-empty
    } catch {
    }
  }
}
