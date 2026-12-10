import { TestBed } from '@angular/core/testing';

import { ReviewCard } from './review-card';

const PHOTO = 'https://cdn.test/portrait.png';
const VIDEO = 'https://cdn.test/clip.mp4';
const PLACEHOLDER = 'images/avatar-placeholder.svg';

describe('ReviewCard', () => {
  function render(inputs: Record<string, unknown> = {}) {
    TestBed.configureTestingModule({ imports: [ReviewCard] });
    const fixture = TestBed.createComponent(ReviewCard);
    fixture.componentRef.setInput('name', 'Mohamed');
    fixture.componentRef.setInput('role', 'Manager');
    fixture.componentRef.setInput('externalId', '000001');
    fixture.componentRef.setInput('status', 'published');
    for (const [key, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(key, value);
    }
    fixture.detectChanges();
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  it('shows an image-only review in the avatar and in the media area', () => {
    const { root } = render({ avatarUrl: PHOTO, imageUrl: PHOTO });
    expect(root.querySelectorAll('img').length).toBe(2);
    expect(root.querySelector('.review-card__avatar')?.getAttribute('src')).toBe(PHOTO);
    expect(root.querySelector('.review-card__media img')?.getAttribute('src')).toBe(PHOTO);
    expect(root.querySelector('.review-card__media video')).toBeNull();
    expect(root.querySelector('.review-card__play')).toBeNull();
  });

  it('shows the image in the avatar and the video in the media area when both exist', () => {
    const { root } = render({ avatarUrl: PHOTO, imageUrl: PHOTO, mediaUrl: VIDEO, playLabel: 'Play' });
    expect(root.querySelectorAll('img').length).toBe(1);
    expect(root.querySelector('.review-card__avatar')?.getAttribute('src')).toBe(PHOTO);
    expect(root.querySelector('.review-card__media img')).toBeNull();
    expect(root.querySelector('.review-card__media video')?.getAttribute('src')).toBe(VIDEO);
    expect(root.querySelector('.review-card__play')?.getAttribute('aria-label')).toBe('Play');
  });

  it('shows a video-only review in the media area with the avatar fallback untouched', () => {
    const { root } = render({ avatarUrl: PLACEHOLDER, mediaUrl: VIDEO, playLabel: 'Play' });
    expect(root.querySelectorAll('img').length).toBe(1);
    expect(root.querySelector('.review-card__avatar')?.getAttribute('src')).toBe(PLACEHOLDER);
    expect(root.querySelector('.review-card__media video')?.getAttribute('src')).toBe(VIDEO);
    expect(root.querySelector('.review-card__media img')).toBeNull();
  });

  it('renders no media area and no broken image when the review has neither', () => {
    const { root } = render({ avatarUrl: PLACEHOLDER });
    expect(root.querySelectorAll('img').length).toBe(1);
    expect(root.querySelector('.review-card__avatar')?.getAttribute('src')).toBe(PLACEHOLDER);
    expect(root.querySelector('.review-card__media')).toBeNull();
    expect(root.querySelector('.review-card__play')).toBeNull();
  });

  it('plays and pauses the video from the play control', () => {
    const { root } = render({ mediaUrl: VIDEO, playLabel: 'Play' });
    const video = root.querySelector('.review-card__media video') as HTMLVideoElement;
    const play = vi.fn();
    const pause = vi.fn();
    video.play = play;
    video.pause = pause;
    const button = root.querySelector('.review-card__play') as HTMLButtonElement;

    button.click();
    expect(play).toHaveBeenCalledTimes(1);

    Object.defineProperty(video, 'paused', { configurable: true, value: false });
    button.click();
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('drops the media shade while the video is playing', () => {
    const { fixture, root } = render({ mediaUrl: VIDEO, playLabel: 'Play' });
    const media = root.querySelector('.review-card__media') as HTMLElement;
    const video = media.querySelector('video') as HTMLVideoElement;

    expect(media.classList).not.toContain('review-card__media--playing');

    video.dispatchEvent(new Event('play'));
    fixture.detectChanges();
    expect(media.classList).toContain('review-card__media--playing');

    video.dispatchEvent(new Event('pause'));
    fixture.detectChanges();
    expect(media.classList).not.toContain('review-card__media--playing');
  });
});
