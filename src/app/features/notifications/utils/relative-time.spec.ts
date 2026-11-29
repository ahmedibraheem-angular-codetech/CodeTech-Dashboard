import { describe, expect, it } from 'vitest';

import { formatRelativeTime } from './relative-time';

const NOW = Date.parse('2026-11-29T12:00:00.000Z');
const ago = (seconds: number) => new Date(NOW - seconds * 1000).toISOString();

describe('formatRelativeTime', () => {
  it('says "now" for the last few seconds', () => {
    expect(formatRelativeTime(ago(5), 'en', NOW)).toBe('now');
    expect(formatRelativeTime(ago(5), 'ar', NOW)).toBe(
      new Intl.RelativeTimeFormat('ar', { numeric: 'auto' }).format(0, 'second'),
    );
  });

  it('counts minutes, hours and days in the dashboard language', () => {
    expect(formatRelativeTime(ago(5 * 60), 'en', NOW)).toBe('5 minutes ago');
    expect(formatRelativeTime(ago(3 * 3600), 'en', NOW)).toBe('3 hours ago');
    expect(formatRelativeTime(ago(2 * 86400), 'en', NOW)).toBe('2 days ago');
    expect(formatRelativeTime(ago(5 * 60), 'ar', NOW)).toBe(
      new Intl.RelativeTimeFormat('ar', { numeric: 'auto' }).format(-5, 'minute'),
    );
  });

  it('never rounds a minute down to zero', () => {
    expect(formatRelativeTime(ago(50), 'en', NOW)).toBe('1 minute ago');
  });

  it('moves on to months and years', () => {
    expect(formatRelativeTime(ago(40 * 86400), 'en', NOW)).toBe('last month');
    expect(formatRelativeTime(ago(400 * 86400), 'en', NOW)).toBe('last year');
  });

  it('is empty for a timestamp it cannot read', () => {
    expect(formatRelativeTime('', 'en', NOW)).toBe('');
    expect(formatRelativeTime('not a date', 'ar', NOW)).toBe('');
  });
});
