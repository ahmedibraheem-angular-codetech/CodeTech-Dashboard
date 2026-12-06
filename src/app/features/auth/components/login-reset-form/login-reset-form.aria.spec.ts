import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, Validators } from '@angular/forms';

import {
  LoginResetForm,
  type LoginResetPasswordFormGroup,
} from './login-reset-form';

describe('LoginResetForm aria-invalid gating', () => {
  function render() {
    TestBed.configureTestingModule({ imports: [LoginResetForm] });
    const fixture = TestBed.createComponent(LoginResetForm);
    const form: LoginResetPasswordFormGroup = new FormGroup({
      password: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.minLength(8)],
      }),
      confirmPassword: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required],
      }),
    });
    fixture.componentRef.setInput('form', form);
    fixture.detectChanges();
    return { fixture, form, root: fixture.nativeElement as HTMLElement };
  }

  it('does not mark pristine password fields aria-invalid before interaction', () => {
    const { root } = render();
    expect(root.querySelector('#reset-password')?.getAttribute('aria-invalid')).toBeNull();
    expect(root.querySelector('#reset-confirm')?.getAttribute('aria-invalid')).toBeNull();
  });

  it('marks password fields aria-invalid after they are touched while invalid', () => {
    const { fixture, form, root } = render();
    form.controls.password.markAsTouched();
    form.controls.confirmPassword.markAsTouched();
    fixture.detectChanges();
    expect(root.querySelector('#reset-password')?.getAttribute('aria-invalid')).toBe('true');
    expect(root.querySelector('#reset-confirm')?.getAttribute('aria-invalid')).toBe('true');
  });
});