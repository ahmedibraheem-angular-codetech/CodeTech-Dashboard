import type { Route, Routes } from '@angular/router';

import type { NotificationTarget } from '../models/notification.model';

/**
 * The dashboard path of each inbox the API names in `target.inbox`. Only used when the path the
 * API sends is not a route of this app (the server's route patterns are a setting, not code).
 */
const INBOX_ROUTES: Readonly<Record<string, string>> = {
  inquiries: '/contact/inquiries',
  'project-requests': '/contact/start',
};

function isRenderable(route: Route): boolean {
  return !!(route.component || route.loadComponent);
}

function matches(routes: Routes, segments: readonly string[]): boolean {
  return routes.some((route) => {
    const path = route.path ?? '';
    if (path === '**' || route.redirectTo !== undefined) {
      return false;
    }
    const parts = path.split('/').filter(Boolean);
    if (parts.length > segments.length) {
      return false;
    }
    if (!parts.every((part, index) => part.startsWith(':') || part === segments[index])) {
      return false;
    }
    const rest = segments.slice(parts.length);
    if (route.children) {
      return matches(route.children, rest);
    }
    return rest.length === 0 && isRenderable(route);
  });
}

/** True when `url` is an in-app path that one of the configured routes renders. */
export function isKnownRoute(routes: Routes, url: string): boolean {
  if (!url.startsWith('/') || url.startsWith('//')) {
    return false;
  }
  const path = url.split(/[?#]/)[0] ?? '';
  const segments = path.split('/').filter(Boolean);
  if (segments.some((segment) => segment === '.' || segment === '..')) {
    return false;
  }
  return matches(routes, segments);
}

/**
 * The path a notification opens: `target.route` when the app has that route, otherwise the
 * inbox's details route built from `target.inbox` and `target.id`. Null when neither exists, so
 * the row stays a plain row instead of landing on the not-found page.
 */
export function resolveNotificationRoute(
  target: NotificationTarget | null,
  routes: Routes,
): string | null {
  if (!target) {
    return null;
  }
  if (isKnownRoute(routes, target.route)) {
    return target.route;
  }
  const inbox = INBOX_ROUTES[target.inbox];
  if (target.type === 'contact_request' && inbox && Number.isInteger(target.id) && target.id > 0) {
    const fallback = `${inbox}/${target.id}`;
    return isKnownRoute(routes, fallback) ? fallback : null;
  }
  return null;
}
