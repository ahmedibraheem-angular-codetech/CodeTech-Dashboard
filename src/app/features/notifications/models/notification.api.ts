import type { PaginationLinks, PaginationMeta } from '../../../core/http/api.model';

/** What clicking a notification opens, exactly as the API sends it. */
export interface NotificationTargetDto {
  type: string;
  inbox: string;
  id: number;
  route: string;
  api: string;
}

export interface NotificationDto {
  id: string;
  type: string;
  title: string;
  body: string | null;
  target: NotificationTargetDto | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

/** `GET /admin/notifications/unread-count` and `POST /admin/notifications/read-all`. */
export interface UnreadCountDto {
  unread_count: number;
}

export interface NotificationsMetaDto extends PaginationMeta {
  /** The badge number, whatever the list filter. */
  unread_count: number;
}

export interface NotificationListDto {
  data: NotificationDto[];
  links: PaginationLinks;
  meta: NotificationsMetaDto;
}
