import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, Validators } from '@angular/forms';

import { LoginForgotForm, type LoginForgotFormGroup } from './login-forgot-form';

describe('LoginForgotForm aria-invalid gating', () => {
  function render() {
    TestBed.configureTestingModule({ imports: [LoginForgotForm] });
    const fixture = TestBed.createComponent(LoginForgotForm);
    const form: LoginForgotFormGroup = new FormGroup({
      email: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.email],
      }),
    });
    fixture.componentRef.setInput('form', form);
    fixture.detectChanges();
    return { fixture, form, root: fixture.nativeElement as HTMLElement };
  }

  it('does not mark the email field aria-invalid before interaction', () => {
    const { root } = render();
    expect(root.querySelector('#forgot-email')?.getAttribute('aria-invalid')).toBeNull();
  });

  it('marks the email field aria-invalid after it is touched while invalid', () => {
    const { fixture, form, root } = render();
    form.controls.email.markAsTouched();
    fixture.detectChanges();
    expect(root.querySelector('#forgot-email')?.getAttribute('aria-invalid')).toBe('true');
  });
});
