import type { ApiEnvelope } from '../../../core/http/api.model';
import type {
  NotificationDto,
  NotificationListDto,
  NotificationTargetDto,
  UnreadCountDto,
} from '../models/notification.api';
import type {
  NotificationItem,
  NotificationsPage,
  NotificationTarget,
} from '../models/notification.model';

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function mapTarget(dto: NotificationTargetDto | null | undefined): NotificationTarget | null {
  if (!dto || typeof dto !== 'object') {
    return null;
  }
  const route = text(dto.route);
  const inbox = text(dto.inbox);
  if (!route || !inbox || typeof dto.id !== 'number') {
    return null;
  }
  return {
    type: typeof dto.type === 'string' ? dto.type : '',
    inbox,
    id: dto.id,
    route,
    api: typeof dto.api === 'string' ? dto.api : '',
  };
}

/** A row without an id or a heading cannot be shown or acted on, so it is dropped. */
export function mapNotification(dto: NotificationDto | null | undefined): NotificationItem | null {
  const id = text(dto?.id);
  const title = text(dto?.title);
  if (!dto || !id || !title) {
    return null;
  }
  return {
    id,
    type: typeof dto.type === 'string' ? dto.type : '',
    title,
    body: text(dto.body),
    target: mapTarget(dto.target),
    read: dto.is_read === true,
    readAt: typeof dto.read_at === 'string' ? dto.read_at : null,
    createdAt: typeof dto.created_at === 'string' ? dto.created_at : '',
  };
}

export function mapNotificationList(envelope: NotificationListDto): NotificationsPage {
  const items = (envelope?.data ?? [])
    .map((dto) => mapNotification(dto))
    .filter((item): item is NotificationItem => item !== null);
  const meta = envelope?.meta;
  return {
    items,
    currentPage: meta?.current_page ?? 1,
    lastPage: meta?.last_page ?? 1,
    total: meta?.total ?? items.length,
    unreadCount: typeof meta?.unread_count === 'number' ? meta.unread_count : null,
  };
}

export function mapUnreadCount(envelope: ApiEnvelope<UnreadCountDto>): number | null {
  const count = envelope?.data?.unread_count;
  return typeof count === 'number' && Number.isFinite(count) ? Math.max(0, count) : null;
}
