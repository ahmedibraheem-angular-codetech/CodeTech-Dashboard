export interface NotificationTarget {
  type: string;
  /** `inquiries` or `project-requests` today. */
  inbox: string;
  id: number;
  /** Dashboard path as sent by the API; validated before it is used. */
  route: string;
  api: string;
}

export interface NotificationItem {
  id: string;
  /** Stable key such as `contact_request.received`; unknown types get a generic icon. */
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
  /** Null when the response did not carry the badge number. */
  unreadCount: number | null;
}

export type NotificationsStatus = 'idle' | 'loading' | 'ready' | 'error' | 'offline';

export type NotificationActionError = 'read' | 'readAll' | 'delete';
