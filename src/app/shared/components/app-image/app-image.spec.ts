import { TestBed } from '@angular/core/testing';

import { AppImage } from './app-image';

describe('AppImage', () => {
  async function render(inputs: Record<string, unknown>) {
    await TestBed.configureTestingModule({ imports: [AppImage] }).compileComponents();
    const fixture = TestBed.createComponent(AppImage);
    for (const [key, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(key, value);
    }
    fixture.detectChanges();
    return fixture;
  }

  it('renders the given source with lazy loading and async decoding', async () => {
    const fixture = await render({ src: 'https://cdn.test/a-480.webp', alt: 'A' });
    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(img).toBeTruthy();
    expect(img.getAttribute('src')).toBe('https://cdn.test/a-480.webp');
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('decoding')).toBe('async');
    expect(img.getAttribute('fetchpriority')).toBeNull();
  });

  it('uses eager loading and high priority for the largest paint image', async () => {
    const fixture = await render({ src: 'https://cdn.test/hero.webp', eager: true, priority: 'high' });
    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('loading')).toBe('eager');
    expect(img.getAttribute('fetchpriority')).toBe('high');
  });

  it('renders nothing when the source and fallback are empty', async () => {
    const fixture = await render({ src: '', alt: 'A' });
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
  });

  it('swaps to the fallback once when the source fails, then stops', async () => {
    const fixture = await render({
      src: 'https://cdn.test/broken.webp',
      fallback: 'images/avatar-placeholder.svg',
    });
    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(img.getAttribute('src')).toBe('images/avatar-placeholder.svg');
    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(img.getAttribute('src')).toBe('images/avatar-placeholder.svg');
    expect(img.classList.contains('app-image--loading')).toBe(false);
  });

  it('stops the loading state when the image fails without a fallback', async () => {
    const fixture = await render({ src: 'https://cdn.test/broken.webp' });
    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(img.classList.contains('app-image--loading')).toBe(true);
    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(img.classList.contains('app-image--loading')).toBe(false);
  });
});
