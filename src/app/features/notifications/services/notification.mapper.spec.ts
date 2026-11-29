import { describe, expect, it } from 'vitest';

import type { NotificationDto, NotificationListDto } from '../models/notification.api';
import { mapNotification, mapNotificationList, mapUnreadCount } from './notification.mapper';

const dto: NotificationDto = {
  id: '9f1c2b7e-4d3a-4f8e-9b6c-1a2d3e4f5a6b',
  type: 'contact_request.received',
  title: 'طلب بدء مشروع جديد',
  body: 'أحمد علي من شركة الأفق · REQ-00042',
  target: {
    type: 'contact_request',
    inbox: 'project-requests',
    id: 42,
    route: '/project-requests/42',
    api: '/api/v1/admin/project-requests/42',
  },
  is_read: false,
  read_at: null,
  created_at: '2026-11-29T09:15:00.000000Z',
};

describe('notification mapper', () => {
  it('maps the documented notification object', () => {
    expect(mapNotification(dto)).toEqual({
      id: dto.id,
      type: 'contact_request.received',
      title: 'طلب بدء مشروع جديد',
      body: 'أحمد علي من شركة الأفق · REQ-00042',
      target: {
        type: 'contact_request',
        inbox: 'project-requests',
        id: 42,
        route: '/project-requests/42',
        api: '/api/v1/admin/project-requests/42',
      },
      read: false,
      readAt: null,
      createdAt: '2026-11-29T09:15:00.000000Z',
    });
  });

  it('keeps a read notification with its first read_at', () => {
    const row = mapNotification({ ...dto, is_read: true, read_at: '2026-11-29T09:20:00.000000Z' });
    expect(row?.read).toBe(true);
    expect(row?.readAt).toBe('2026-11-29T09:20:00.000000Z');
  });

  it('allows a null body and a null target', () => {
    const row = mapNotification({ ...dto, body: null, target: null });
    expect(row?.body).toBeNull();
    expect(row?.target).toBeNull();
  });

  it('keeps types it does not know so the UI can draw a generic icon', () => {
    expect(mapNotification({ ...dto, type: 'something.new' })?.type).toBe('something.new');
  });

  it('drops a target it cannot open instead of inventing one', () => {
    const broken = { ...dto.target!, route: '' };
    expect(mapNotification({ ...dto, target: broken })?.target).toBeNull();
  });

  it('drops rows without an id or a title', () => {
    expect(mapNotification({ ...dto, id: '' })).toBeNull();
    expect(mapNotification({ ...dto, title: '  ' })).toBeNull();
    expect(mapNotification(null)).toBeNull();
  });

  it('maps a page with its paging state and the badge number', () => {
    const envelope: NotificationListDto = {
      data: [dto, { ...dto, id: '' }],
      links: { first: null, last: null, prev: null, next: 'next' },
      meta: {
        current_page: 1,
        from: 1,
        last_page: 2,
        path: 'p',
        per_page: 10,
        to: 2,
        total: 14,
        unread_count: 3,
      },
    };
    const page = mapNotificationList(envelope);
    expect(page.items).toHaveLength(1);
    expect(page).toMatchObject({ currentPage: 1, lastPage: 2, total: 14, unreadCount: 3 });
  });

  it('reads the unread count and never goes below zero', () => {
    expect(mapUnreadCount({ data: { unread_count: 3 } })).toBe(3);
    expect(mapUnreadCount({ data: { unread_count: -2 } })).toBe(0);
    expect(mapUnreadCount({} as never)).toBeNull();
  });
});
