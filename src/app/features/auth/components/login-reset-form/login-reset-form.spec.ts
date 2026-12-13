import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, Validators } from '@angular/forms';

import { LanguageService } from '../../../../core/services/language.service';
import { MIN_PASSWORD_LENGTH } from '../../../../shared/validation/password';
import { passwordMatchValidator } from '../../pages/login/login';
import { LoginResetForm, type LoginResetPasswordFormGroup } from './login-reset-form';

describe('LoginResetForm submit arrow', () => {
  function render(language: 'ar' | 'en') {
    localStorage.clear();
    TestBed.configureTestingModule({ imports: [LoginResetForm] });
    TestBed.inject(LanguageService).set(language);
    const fixture = TestBed.createComponent(LoginResetForm);
    const form: LoginResetPasswordFormGroup = new FormGroup({
      password: new FormControl('', { nonNullable: true }),
      confirmPassword: new FormControl('', { nonNullable: true }),
    });
    fixture.componentRef.setInput('form', form);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('points forward to the right in English', () => {
    const root = render('en');
    expect(root.querySelector('button[type="submit"] .pi-angle-double-right')).not.toBeNull();
    expect(root.querySelector('button[type="submit"] .pi-angle-left')).toBeNull();
  });

  it('points forward to the left in Arabic', () => {
    const root = render('ar');
    expect(root.querySelector('button[type="submit"] .pi-angle-double-left')).not.toBeNull();
  });

  it('marks both password inputs so they follow the page direction in Arabic', () => {
    const root = render('ar');
    const fields = [...root.querySelectorAll<HTMLInputElement>('input.auth-password')];
    expect(fields.length).toBe(2);
    expect(fields.map((field) => field.id)).toEqual(['reset-password', 'reset-confirm']);
  });
});

describe('LoginResetForm password checklist', () => {
  function render(language: 'ar' | 'en') {
    localStorage.clear();
    TestBed.configureTestingModule({ imports: [LoginResetForm] });
    TestBed.inject(LanguageService).set(language);
    const fixture = TestBed.createComponent(LoginResetForm);
    const form: LoginResetPasswordFormGroup = new FormGroup(
      {
        password: new FormControl('', {
          nonNullable: true,
          validators: [Validators.required, Validators.minLength(MIN_PASSWORD_LENGTH)],
        }),
        confirmPassword: new FormControl('', {
          nonNullable: true,
          validators: [Validators.required],
        }),
      },
      { validators: passwordMatchValidator() },
    );
    fixture.componentRef.setInput('form', form);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const type = (name: 'password' | 'confirmPassword', value: string) => {
      form.controls[name].setValue(value);
      fixture.detectChanges();
    };
    const items = () => [...root.querySelectorAll<HTMLElement>('.reset-rules__item')];
    return { root, form, type, items };
  }

  it('shows two unsatisfied rules before anything is typed', () => {
    const { items } = render('en');
    const rules = items();
    expect(rules.length).toBe(2);
    expect(rules.map((item) => item.classList.contains('reset-rules__item--ok'))).toEqual([
      false,
      false,
    ]);
    expect(rules[0]?.querySelector('.pi-circle')).not.toBeNull();
    expect(rules[0]?.querySelector('.pi-check-circle')).toBeNull();
  });

  it('marks the length rule satisfied only at the minimum length the validator requires', () => {
    const { type, items } = render('en');
    type('password', 'a'.repeat(MIN_PASSWORD_LENGTH - 1));
    expect(items()[0]?.classList.contains('reset-rules__item--ok')).toBe(false);
    type('password', 'a'.repeat(MIN_PASSWORD_LENGTH));
    expect(items()[0]?.classList.contains('reset-rules__item--ok')).toBe(true);
    expect(items()[0]?.querySelector('.pi-check-circle')).not.toBeNull();
  });

  it('marks the match rule satisfied only when both passwords agree', () => {
    const { type, items } = render('en');
    type('password', 'abcdefgh');
    type('confirmPassword', 'abcdefgi');
    expect(items()[1]?.classList.contains('reset-rules__item--ok')).toBe(false);
    type('confirmPassword', 'abcdefgh');
    expect(items()[1]?.classList.contains('reset-rules__item--ok')).toBe(true);
  });

  it('keeps the rules unsatisfied while the confirm field is still empty', () => {
    const { type, items } = render('en');
    type('password', 'abcdefgh');
    expect(items()[1]?.classList.contains('reset-rules__item--ok')).toBe(false);
  });

  it('renders the rules in English', () => {
    const { items } = render('en');
    expect(items()[0]?.textContent).toContain(`At Least ${MIN_PASSWORD_LENGTH} Characters`);
    expect(items()[1]?.textContent).toContain('Both Passwords Match');
  });

  it('renders the rules in Arabic', () => {
    const { items } = render('ar');
    expect(items()[0]?.textContent).toContain(`على الأقل ${MIN_PASSWORD_LENGTH} أحرف`);
    expect(items()[1]?.textContent).toContain('كلمتا المرور متطابقتان');
  });
});

describe('LoginResetForm confirm feedback', () => {
  function render() {
    localStorage.clear();
    TestBed.configureTestingModule({ imports: [LoginResetForm] });
    TestBed.inject(LanguageService).set('en');
    const fixture = TestBed.createComponent(LoginResetForm);
    const form: LoginResetPasswordFormGroup = new FormGroup(
      {
        password: new FormControl('', {
          nonNullable: true,
          validators: [Validators.required, Validators.minLength(MIN_PASSWORD_LENGTH)],
        }),
        confirmPassword: new FormControl('', {
          nonNullable: true,
          validators: [Validators.required],
        }),
      },
      { validators: passwordMatchValidator() },
    );
    fixture.componentRef.setInput('form', form);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const type = (name: 'password' | 'confirmPassword', value: string) => {
      form.controls[name].setValue(value);
      fixture.detectChanges();
    };
    const feedback = () => root.querySelector('#reset-confirm-feedback');
    const error = () => feedback()?.querySelector('app-field-error') ?? null;
    const success = () => feedback()?.querySelector('.reset-match__ok') ?? null;
    return { root, form, type, feedback, error, success, fixture };
  }

  it('keeps the live region in the DOM before anything is typed', () => {
    const { feedback, error, success } = render();
    expect(feedback()).not.toBeNull();
    expect(feedback()?.getAttribute('aria-live')).toBe('polite');
    expect(error()).toBeNull();
    expect(success()).toBeNull();
  });

  it('points the confirm input at the live region', () => {
    const { root } = render();
    const confirm = root.querySelector('#reset-confirm');
    expect(confirm?.getAttribute('aria-describedby')).toBe('reset-confirm-feedback');
  });

  it('shows nothing while the confirm field is still empty', () => {
    const { type, error, success } = render();
    type('password', 'abcdefgh');
    expect(error()).toBeNull();
    expect(success()).toBeNull();
  });

  it('waits for blur before flagging a shorter mismatching confirm value', () => {
    const { form, type, error, fixture } = render();
    type('password', 'abcdefgh');
    type('confirmPassword', 'abcd');
    expect(error()).toBeNull();
    form.controls.confirmPassword.markAsTouched();
    fixture.detectChanges();
    expect(error()?.textContent).toContain('Passwords Do Not Match');
  });

  it('flags the mismatch as soon as the confirm value is as long as the password', () => {
    const { type, error } = render();
    type('password', 'abcdefgh');
    type('confirmPassword', 'abcdefgi');
    expect(error()?.textContent).toContain('Passwords Do Not Match');
  });

  it('shows the success line without any blur once both values match', () => {
    const { form, type, error, success } = render();
    type('password', 'abcdefgh');
    type('confirmPassword', 'abcdefgh');
    expect(form.controls.confirmPassword.touched).toBe(false);
    expect(success()?.textContent).toContain('Both Passwords Match');
    expect(error()).toBeNull();
  });

  it('never shows the success line and the mismatch at the same time', () => {
    const { type, error, success } = render();
    type('password', 'abcdefgh');
    type('confirmPassword', 'abcdefgi');
    expect(error()).not.toBeNull();
    expect(success()).toBeNull();
    type('confirmPassword', 'abcdefgh');
    expect(success()).not.toBeNull();
    expect(error()).toBeNull();
  });
});
