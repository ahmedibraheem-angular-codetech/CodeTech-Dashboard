export interface NotificationTarget {
  type: string;
  inbox: string;
  id: number;
  route: string;
  api: string;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string | null;
  target: NotificationTarget | null;
  read: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsPage {
  items: NotificationItem[];
  currentPage: number;
  lastPage: number;
  total: number;
  unreadCount: number | null;
}

export type NotificationsStatus = 'idle' | 'loading' | 'ready' | 'error' | 'offline';

export type NotificationActionError = 'read' | 'readAll' | 'delete';
