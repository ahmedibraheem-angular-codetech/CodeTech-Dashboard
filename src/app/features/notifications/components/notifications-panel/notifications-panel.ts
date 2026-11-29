import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { Router } from '@angular/router';

import { LanguageService } from '../../../../core/services/language.service';
import { AppButton } from '../../../../shared/components/app-button/app-button';
import type { NotificationItem } from '../../models/notification.model';
import { NotificationsService } from '../../services/notifications.service';
import { resolveNotificationRoute } from '../../utils/notification-route';
import { formatRelativeTime } from '../../utils/relative-time';

interface NotificationRow {
  item: NotificationItem;
  icon: string;
  time: string;
}

/** Types the dashboard has an icon for; anything newer gets the generic bell. */
const TYPE_ICONS: Readonly<Record<string, string>> = {
  'contact_request.received': 'pi-envelope',
};

/** The bell's dropdown: header, rows, and the loading / empty / error / load-more states. */
@Component({
  selector: 'app-notifications-panel',
  imports: [AppButton],
  templateUrl: './notifications-panel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationsPanel {
  protected readonly service = inject(NotificationsService);
  protected readonly lang = inject(LanguageService);
  private readonly router = inject(Router);

  /** Emitted when a row is opened, so the host can close the dropdown. */
  readonly closed = output<void>();

  protected readonly skeletons = [0, 1, 2];

  protected readonly rows = computed<NotificationRow[]>(() => {
    const language = this.lang.language();
    return this.service.items().map((item) => ({
      item,
      icon: TYPE_ICONS[item.type] ?? 'pi-bell',
      time: formatRelativeTime(item.createdAt, language),
    }));
  });

  protected readonly failureKey = computed(() =>
    this.service.status() === 'offline' ? 'common.offlineTitle' : 'notifications.loadError',
  );

  protected readonly moreLabel = computed(() => {
    if (this.service.loadingMore()) {
      return this.lang.t('common.loading');
    }
    return this.lang.t(this.service.loadMoreFailed() ? 'common.retry' : 'notifications.loadMore');
  });

  protected retry(): void {
    this.service.load();
  }

  /** Marks the row read, then opens the screen it points at when the app has that route. */
  protected open(item: NotificationItem): void {
    this.service.markRead(item.id);
    const route = resolveNotificationRoute(item.target, this.router.config);
    this.closed.emit();
    if (route) {
      void this.router.navigateByUrl(route);
    }
  }
}
