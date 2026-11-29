import type { AppLanguage } from '../../../core/i18n/language';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const MONTH = 30 * DAY;
const YEAR = 365 * DAY;

/** «5 minutes ago» / «منذ 5 دقائق» for an ISO timestamp; empty when it cannot be read. */
export function formatRelativeTime(
  iso: string,
  language: AppLanguage,
  now: number = Date.now(),
): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) {
    return '';
  }
  const seconds = Math.round((at - now) / 1000);
  const age = Math.abs(seconds);
  const format = new Intl.RelativeTimeFormat(language === 'ar' ? 'ar' : 'en', { numeric: 'auto' });
  const sign = seconds < 0 ? -1 : 1;

  if (age < 45) {
    return format.format(0, 'second');
  }
  if (age < HOUR) {
    return format.format(sign * Math.max(1, Math.floor(age / MINUTE)), 'minute');
  }
  if (age < DAY) {
    return format.format(sign * Math.floor(age / HOUR), 'hour');
  }
  if (age < MONTH) {
    return format.format(sign * Math.floor(age / DAY), 'day');
  }
  if (age < YEAR) {
    return format.format(sign * Math.floor(age / MONTH), 'month');
  }
  return format.format(sign * Math.floor(age / YEAR), 'year');
}
