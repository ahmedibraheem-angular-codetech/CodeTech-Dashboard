import type { PaginationLinks, PaginationMeta } from '../../../core/http/api.model';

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

export interface UnreadCountDto {
  unread_count: number;
}

export interface NotificationsMetaDto extends PaginationMeta {
  unread_count: number;
}

export interface NotificationListDto {
  data: NotificationDto[];
  links: PaginationLinks;
  meta: NotificationsMetaDto;
}
