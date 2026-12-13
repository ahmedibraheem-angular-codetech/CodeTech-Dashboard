import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  type AbstractControl,
  FormBuilder,
  type ValidationErrors,
  type ValidatorFn,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';

import { failureMessageKey, isAuthError } from '../../../../core/auth/auth.error';
import { AuthService } from '../../../../core/auth/auth.service';
import { LanguageService } from '../../../../core/services/language.service';
import { MIN_PASSWORD_LENGTH } from '../../../../shared/validation/password';
import { AuthShell } from '../../../../layout/auth-layout/auth-shell';
import { AuthOtpForm } from '../../components/auth-otp-form/auth-otp-form';
import { LoginForgotForm } from '../../components/login-forgot-form/login-forgot-form';
import { LoginForm } from '../../components/login-form/login-form';
import { LoginResetForm } from '../../components/login-reset-form/login-reset-form';
import { LoginResetSuccess } from '../../components/login-reset-success/login-reset-success';

export type LoginView = 'login' | 'forgot' | 'forgot-otp' | 'forgot-reset';

export function passwordMatchValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const password = control.get('password')?.value;
    const confirm = control.get('confirmPassword')?.value;
    if (!password || !confirm || password === confirm) {
      return null;
    }
    return { mismatch: true };
  };
}

@Component({
  selector: 'app-login',
  imports: [AuthShell, LoginForm, LoginForgotForm, AuthOtpForm, LoginResetForm, LoginResetSuccess],
  templateUrl: './login.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  readonly lang = inject(LanguageService);

  readonly view = signal<LoginView>('login');
  readonly submitting = signal(false);
  readonly credentialError = signal(false);
  readonly showPassword = signal(false);
  readonly showResetPassword = signal(false);
  readonly showResetConfirm = signal(false);
  readonly resetSubmitting = signal(false);
  readonly otpSubmitting = signal(false);
  readonly otpInvalid = signal(false);
  readonly otpExpired = signal(false);
  readonly otpRemaining = signal(0);
  readonly successOpen = signal(false);

  private resetToken: string | null = null;

  readonly remember = signal(false);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  readonly resetForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  readonly otpForm = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.pattern(/^\d{4}$/)]],
  });

  readonly newPasswordForm = this.fb.nonNullable.group(
    {
      password: ['', [Validators.required, Validators.minLength(MIN_PASSWORD_LENGTH)]],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: passwordMatchValidator() },
  );

  private otpTimer: ReturnType<typeof setInterval> | undefined;

  constructor() {
    const onPop = () => {
      if (this.view() !== 'login') {
        this.backToLogin();
      }
    };
    window.addEventListener('popstate', onPop);
    this.destroyRef.onDestroy(() => {
      window.removeEventListener('popstate', onPop);
      this.clearOtpTimer();
    });
  }

  private goTo(view: LoginView, replace = false): void {
    if (replace) {
      history.replaceState({ authView: view }, '');
    } else {
      history.pushState({ authView: view }, '');
    }
    this.view.set(view);
  }

  otpClock(): string {
    const total = this.otpRemaining();
    const minutes = Math.floor(total / 60)
      .toString()
      .padStart(2, '0');
    const seconds = (total % 60).toString().padStart(2, '0');
    return `${minutes}:${seconds}`;
  }

  openForgot(): void {
    this.resetForm.reset({ email: this.form.controls.email.value });
    this.goTo('forgot');
  }

  backToLogin(): void {
    this.clearOtpTimer();
    this.resetToken = null;
    this.otpInvalid.set(false);
    this.otpForm.reset({ code: '' });
    this.newPasswordForm.reset({ password: '', confirmPassword: '' });
    this.successOpen.set(false);
    this.view.set('login');
  }

  backToForgot(): void {
    this.clearOtpTimer();
    this.resetToken = null;
    this.otpInvalid.set(false);
    this.otpForm.reset({ code: '' });
    this.goTo('forgot');
  }

  submit(): void {
    this.credentialError.set(false);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    const { email, password } = this.form.getRawValue();
    this.auth
      .login(email, password, this.remember())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => void this.router.navigate(['/verify']),
        error: (error: unknown) => {
          this.submitting.set(false);
          if (isAuthError(error, 'invalid-password')) {
            this.credentialError.set(true);
            return;
          }
          this.messages.add({ severity: 'error', summary: this.lang.t(failureMessageKey(error)) });
        },
      });
  }

  sendReset(): void {
    if (this.resetForm.invalid) {
      this.resetForm.markAllAsTouched();
      return;
    }
    this.resetToken = null;
    this.resetSubmitting.set(true);
    this.auth
      .sendCode(this.resetForm.controls.email.value)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.resetSubmitting.set(false);
          this.otpForm.reset({ code: '' });
          this.otpInvalid.set(false);
          this.goTo('forgot-otp');
          this.startOtpTimer(60);
        },
        error: (error: unknown) => {
          this.resetSubmitting.set(false);
          this.messages.add({ severity: 'error', summary: this.lang.t(failureMessageKey(error)) });
        },
      });
  }

  submitOtp(): void {
    this.otpInvalid.set(false);
    this.otpExpired.set(false);
    if (this.otpForm.invalid) {
      this.otpForm.markAllAsTouched();
      return;
    }
    this.otpSubmitting.set(true);
    this.auth
      .verifyResetCode(this.resetForm.controls.email.value, this.otpForm.controls.code.value)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (token) => {
          this.otpSubmitting.set(false);
          this.resetToken = token;
          this.newPasswordForm.reset({ password: '', confirmPassword: '' });
          this.goTo('forgot-reset', true);
        },
        error: (error: unknown) => {
          this.otpSubmitting.set(false);
          if (isAuthError(error, 'expired-otp')) {
            this.otpExpired.set(true);
            this.otpForm.reset({ code: '' });
            return;
          }
          if (isAuthError(error, 'invalid-otp')) {
            this.otpInvalid.set(true);
            return;
          }
          this.messages.add({ severity: 'error', summary: this.lang.t(failureMessageKey(error)) });
        },
      });
  }

  resendOtp(): void {
    if (this.otpRemaining() > 0 && !this.otpExpired()) {
      return;
    }
    this.otpForm.reset({ code: '' });
    this.otpInvalid.set(false);
    this.otpExpired.set(false);
    this.auth
      .sendCode(this.resetForm.controls.email.value)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.startOtpTimer(60),
        error: (error: unknown) =>
          this.messages.add({ severity: 'error', summary: this.lang.t(failureMessageKey(error)) }),
      });
  }

  clearOtpInvalid(): void {
    this.otpInvalid.set(false);
    this.otpExpired.set(false);
  }

  submitNewPassword(): void {
    if (this.newPasswordForm.invalid) {
      this.newPasswordForm.markAllAsTouched();
      return;
    }
    const token = this.resetToken;
    if (!token) {
      this.messages.add({ severity: 'error', summary: this.lang.t('auth.unavailable') });
      return;
    }
    this.resetSubmitting.set(true);
    const { password, confirmPassword } = this.newPasswordForm.getRawValue();
    this.auth
      .resetPassword(this.resetForm.controls.email.value, token, password, confirmPassword)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.resetSubmitting.set(false);
          this.resetToken = null;
          this.successOpen.set(true);
        },
        error: (error: unknown) => {
          this.resetSubmitting.set(false);
          this.messages.add({ severity: 'error', summary: this.lang.t(failureMessageKey(error)) });
        },
      });
  }

  finishResetSuccess(): void {
    this.successOpen.set(false);
    this.backToLogin();
  }

  private startOtpTimer(seconds: number): void {
    this.clearOtpTimer();
    this.otpRemaining.set(seconds);
    this.otpTimer = setInterval(() => {
      this.otpRemaining.update((value) => {
        if (value <= 1) {
          this.clearOtpTimer();
          return 0;
        }
        return value - 1;
      });
    }, 1000);
  }

  private clearOtpTimer(): void {
    if (this.otpTimer) {
      clearInterval(this.otpTimer);
      this.otpTimer = undefined;
    }
    this.otpRemaining.set(0);
  }
}
