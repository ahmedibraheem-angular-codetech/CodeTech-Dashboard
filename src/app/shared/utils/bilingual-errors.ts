import {
  type Signal,
  type WritableSignal,
  computed,
  effect,
  signal,
  untracked,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import type { AbstractControl } from '@angular/forms';
import { map, startWith, switchMap } from 'rxjs';

import type { AppLanguage } from '../../core/i18n/language';

const LANGS: readonly AppLanguage[] = ['ar', 'en'];
const attempts = new WeakMap<AbstractControl, WritableSignal<number>>();

function attemptSignal(control: AbstractControl): WritableSignal<number> {
  let value = attempts.get(control);
  if (!value) {
    value = signal(0);
    attempts.set(control, value);
  }
  return value;
}

export function revealInvalid(control: AbstractControl): void {
  control.markAllAsTouched();
  attemptSignal(control).update((n) => n + 1);
}

export function watchBilingualErrors(
  form: () => AbstractControl,
  locale: WritableSignal<AppLanguage>,
  controlsOf: (form: AbstractControl, locale: AppLanguage) => AbstractControl[],
): Signal<readonly AppLanguage[]> {
  const tick = toSignal(
    toObservable(computed(form)).pipe(
      switchMap((f) => f.events.pipe(startWith(null))),
      map(() => ({})),
    ),
    { initialValue: {} },
  );
  const attempt = computed(() => attemptSignal(form())());

  effect(() => {
    if (attempt() === 0) {
      return;
    }
    untracked(() => {
      const f = form();
      const bad = LANGS.filter((l) => controlsOf(f, l).some((c) => c.invalid));
      if (bad.length > 0 && !bad.includes(locale())) {
        locale.set(bad[0]);
      }
    });
  });

  return computed(() => {
    tick();
    attempt();
    const f = form();
    return LANGS.filter((l) => controlsOf(f, l).some((c) => c.touched && c.invalid));
  });
}

export function watchBilingualModelErrors(
  invalid: (language: AppLanguage) => boolean,
  locale: WritableSignal<AppLanguage>,
  attempt: Signal<number>,
): Signal<readonly AppLanguage[]> {
  effect(() => {
    if (attempt() === 0) {
      return;
    }
    untracked(() => {
      const bad = LANGS.filter((language) => invalid(language));
      if (bad.length > 0 && !bad.includes(locale())) {
        locale.set(bad[0]);
      }
    });
  });

  return computed(() => {
    return LANGS.filter((language) => invalid(language));
  });
}
