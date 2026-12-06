import type { Route, Routes } from '@angular/router';

import type { NotificationTarget } from '../models/notification.model';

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
