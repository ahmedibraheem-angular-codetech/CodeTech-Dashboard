import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { API_BASE_URL } from '../../../core/config/api';
import { LanguageService } from '../../../core/services/language.service';
import { environment } from '../../../../environments/environment';
import { Header } from './header';

describe('Header language chip (Figma parity)', () => {
  function render() {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([])),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: environment.apiUrl },
      ],
    });
    const fixture = TestBed.createComponent(Header);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    return { fixture, root, lang: TestBed.inject(LanguageService) };
  }

  const chip = (root: HTMLElement) => root.querySelector('.topbar__lang') as HTMLElement;
  const flag = (root: HTMLElement) =>
    root.querySelector('.topbar__lang-flag')?.getAttribute('src') ?? '';

  it('shows the current language with its own flag while Arabic is active', () => {
    const { fixture, root, lang } = render();
    lang.set('ar');
    fixture.detectChanges();

    expect(chip(root).textContent?.trim()).toBe('عربي');
    expect(flag(root)).toBe('images/flag-sa.png');
  });

  it('shows English with the UK flag while English is active, and clicking still toggles', () => {
    const { fixture, root, lang } = render();
    lang.set('en');
    fixture.detectChanges();

    expect(chip(root).textContent?.trim()).toBe('English');
    expect(flag(root)).toBe('images/flag-gb.svg');

    chip(root).click();
    fixture.detectChanges();

    expect(lang.language()).toBe('ar');
    expect(chip(root).textContent?.trim()).toBe('عربي');
  });
});
