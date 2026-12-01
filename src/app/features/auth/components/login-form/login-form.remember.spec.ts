import { Component } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { TestBed } from '@angular/core/testing';

import { LanguageService } from '../../../../core/services/language.service';
import { LoginForm, type LoginFormGroup } from './login-form';

@Component({
  selector: 'app-login-form-remember-host',
  imports: [LoginForm],
  template: '<app-login-form [form]="form" />',
})
class Host {
  readonly form: LoginFormGroup = new FormGroup({
    email: new FormControl('', { nonNullable: true }),
    password: new FormControl('', { nonNullable: true }),
  });
}

describe('LoginForm remember switch', () => {
  function render() {
    localStorage.clear();
    TestBed.configureTestingModule({ imports: [Host] });
    TestBed.inject(LanguageService).set('ar');
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const form = fixture.debugElement.children[0]!.componentInstance as LoginForm;
    const changes: boolean[] = [];
    form.remember.subscribe((value: boolean) => changes.push(value));
    const root = fixture.nativeElement as HTMLElement;
    return { fixture, root, form, changes };
  }

  it('keeps the switch outside the label and names it with aria-label too', () => {
    const { root } = render();
    const toggle = root.querySelector('.remember p-toggleswitch');

    expect(toggle).not.toBeNull();
    expect(toggle?.closest('label')).toBeNull();
    expect(toggle?.querySelector('input')?.getAttribute('aria-label')).toBe('تذكرني');
    expect(root.querySelector('label[for="remember"]')?.textContent?.trim()).toBe('تذكرني');
  });

  it('flips the value once when the switch is clicked', () => {
    const { fixture, root, form, changes } = render();

    root.querySelector<HTMLElement>('.remember p-toggleswitch')?.click();
    fixture.detectChanges();

    expect(changes).toEqual([true]);
    expect(form.remember()).toBe(true);
    expect(root.querySelector<HTMLInputElement>('#remember')?.checked).toBe(true);
  });

  it('flips it back with a second click on the switch', () => {
    const { fixture, root, form, changes } = render();
    const toggle = root.querySelector<HTMLElement>('.remember p-toggleswitch');

    toggle?.click();
    fixture.detectChanges();
    toggle?.click();
    fixture.detectChanges();

    expect(changes).toEqual([true, false]);
    expect(form.remember()).toBe(false);
  });

  it('still flips the value once when the "تذكرني" text is clicked', () => {
    const { fixture, root, form, changes } = render();

    root.querySelector<HTMLLabelElement>('label[for="remember"]')?.click();
    fixture.detectChanges();

    expect(changes).toEqual([true]);
    expect(form.remember()).toBe(true);
    expect(root.querySelector<HTMLInputElement>('#remember')?.checked).toBe(true);
  });
});
