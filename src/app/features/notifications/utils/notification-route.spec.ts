import { Component } from '@angular/core';
import type { Routes } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { routes as appRoutes } from '../../../app.routes';
import type { NotificationTarget } from '../models/notification.model';
import { isKnownRoute, resolveNotificationRoute } from './notification-route';

@Component({ template: '' })
class Stub {}

const target = (over: Partial<NotificationTarget> = {}): NotificationTarget => ({
  type: 'contact_request',
  inbox: 'project-requests',
  id: 42,
  route: '/project-requests/42',
  api: '/api/v1/admin/project-requests/42',
  ...over,
});

describe('isKnownRoute', () => {
  const routes: Routes = [
    {
      path: '',
      component: Stub,
      children: [
        { path: '', component: Stub },
        { path: 'contact/start', children: [{ path: ':id', component: Stub }] },
        { path: 'old', redirectTo: '/', pathMatch: 'full' },
      ],
    },
    { path: '**', component: Stub },
  ];

  it('matches static, nested and parameter segments', () => {
    expect(isKnownRoute(routes, '/')).toBe(true);
    expect(isKnownRoute(routes, '/contact/start/42')).toBe(true);
    expect(isKnownRoute(routes, '/contact/start/42?x=1#top')).toBe(true);
  });

  it('does not treat the wildcard or a redirect as a real screen', () => {
    expect(isKnownRoute(routes, '/nowhere/1')).toBe(false);
    expect(isKnownRoute(routes, '/old')).toBe(false);
  });

  it('rejects a parent path with no screen of its own', () => {
    expect(isKnownRoute(routes, '/contact/start')).toBe(false);
  });

  it('only accepts in-app absolute paths', () => {
    expect(isKnownRoute(routes, 'contact/start/42')).toBe(false);
    expect(isKnownRoute(routes, '//evil.example/contact/start/42')).toBe(false);
    expect(isKnownRoute(routes, 'https://evil.example/')).toBe(false);
    expect(isKnownRoute(routes, '/contact/../contact/start/42')).toBe(false);
  });
});

describe('resolveNotificationRoute against the dashboard routes', () => {
  it('has the inbox detail routes the fallback relies on', () => {
    expect(isKnownRoute(appRoutes, '/contact/inquiries/42')).toBe(true);
    expect(isKnownRoute(appRoutes, '/contact/start/42')).toBe(true);
  });

  it('does not know the paths the API sends today', () => {
    expect(isKnownRoute(appRoutes, '/inquiries/42')).toBe(false);
    expect(isKnownRoute(appRoutes, '/project-requests/42')).toBe(false);
  });

  it('opens a project request in «بدء المشاريع»', () => {
    expect(resolveNotificationRoute(target(), appRoutes)).toBe('/contact/start/42');
  });

  it('opens an inquiry in «الاستفسارات»', () => {
    const inquiry = target({ inbox: 'inquiries', route: '/inquiries/7', id: 7 });
    expect(resolveNotificationRoute(inquiry, appRoutes)).toBe('/contact/inquiries/7');
  });

  it('uses target.route as is once the server sends a path the app has', () => {
    const fixed = target({ route: '/contact/start/42' });
    expect(resolveNotificationRoute(fixed, appRoutes)).toBe('/contact/start/42');
  });

  it('opens nothing for a missing target, an unknown inbox or another record type', () => {
    expect(resolveNotificationRoute(null, appRoutes)).toBeNull();
    expect(resolveNotificationRoute(target({ inbox: 'orders' }), appRoutes)).toBeNull();
    expect(resolveNotificationRoute(target({ type: 'article' }), appRoutes)).toBeNull();
    expect(resolveNotificationRoute(target({ id: 0 }), appRoutes)).toBeNull();
  });
});
