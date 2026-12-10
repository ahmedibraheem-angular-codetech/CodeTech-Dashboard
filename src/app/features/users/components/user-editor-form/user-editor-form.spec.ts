import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { describe, expect, it } from 'vitest';

import { flushUi } from '../../../../../testing/flush-ui';
import type { UserStatus } from '../../models/user.model';
import { UserEditorForm, type UserEditorFormGroup } from './user-editor-form';

function editorForm(): UserEditorFormGroup {
  return new FormGroup({
    name: new FormControl('', { nonNullable: true }),
    nameEn: new FormControl('', { nonNullable: true }),
    email: new FormControl('', { nonNullable: true }),
    phone: new FormControl('', { nonNullable: true }),
    roleId: new FormControl<number | null>(null),
    status: new FormControl<UserStatus | null>('active'),
  });
}

describe('UserEditorForm', () => {
  async function render(locale: 'ar' | 'en') {
    TestBed.configureTestingModule({ imports: [UserEditorForm] });
    const fixture = TestBed.createComponent(UserEditorForm);
    fixture.componentRef.setInput('form', editorForm());
    fixture.componentRef.setInput('roles', []);
    fixture.componentRef.setInput('locale', locale);
    fixture.detectChanges();
    await flushUi(fixture);
    return fixture;
  }

  it('renders the English name field labelled User Name in the English view', async () => {
    const fixture = await render('en');
    expect(fixture.nativeElement.querySelector('[formcontrolname="nameEn"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[formcontrolname="name"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('User Name');
  });

  it('keeps the English name field out of the Arabic view', async () => {
    const fixture = await render('ar');
    expect(fixture.nativeElement.querySelector('[formcontrolname="name"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[formcontrolname="nameEn"]')).toBeNull();
  });

  it('shows the English name validation message once the field has an error', async () => {
    const fixture = await render('en');
    const control = fixture.componentInstance.form().controls.nameEn;
    control.setErrors({ pattern: true });
    control.markAsTouched();
    fixture.changeDetectorRef.markForCheck();
    await flushUi(fixture);
    const error = fixture.nativeElement.querySelector('#user-name-en-error');
    expect(error).not.toBeNull();
    expect(error.textContent).toContain('Required');
  });
});
