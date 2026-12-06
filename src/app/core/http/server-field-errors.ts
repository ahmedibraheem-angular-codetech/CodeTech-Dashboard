import type { AbstractControl, FormGroup } from '@angular/forms';

import { isApiError } from './api-error';

export function applyServerFieldErrors(
  form: FormGroup,
  error: unknown,
  fields: Readonly<Record<string, string>>,
): boolean {
  if (!isApiError(error) || error.kind !== 'validation') {
    return false;
  }
  let applied = false;
  for (const key of Object.keys(error.fieldErrors)) {
    const name = fields[key];
    const control: AbstractControl | null = name ? form.get(name) : null;
    if (control) {
      const message = error.fieldErrors[key]?.[0]?.trim();
      control.setErrors({ ...(control.errors ?? {}), server: message || true });
      control.markAsTouched();
      applied = true;
    }
  }
  return applied;
}
