import { ChangeDetectionStrategy, Component, computed, inject, viewChild } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Button } from 'primeng/button';
import { Popover } from 'primeng/popover';
import { Tooltip } from 'primeng/tooltip';

import { Breadcrumbs } from '../breadcrumbs/breadcrumbs';
import { LanguageService } from '../../../core/services/language.service';
import { LayoutService } from '../../../core/services/layout.service';
import { NotificationsPanel } from '../../../features/notifications/components/notifications-panel/notifications-panel';
import { NotificationsService } from '../../../features/notifications/services/notifications.service';
import { AppButton } from '../../../shared/components/app-button/app-button';
import { UserAvatar } from '../../../shared/components/user-avatar/user-avatar';

@Component({
  selector: 'app-header',
  imports: [
    Button,
    AppButton,
    Popover,
    Tooltip,
    RouterLink,
    RouterLinkActive,
    Breadcrumbs,
    NotificationsPanel,
    UserAvatar,
  ],
  templateUrl: './header.html',
  styleUrl: './header.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Header {
  readonly lang = inject(LanguageService);
  readonly layout = inject(LayoutService);
  readonly alerts = inject(NotificationsService);
  /** The language the button switches to, not the one in use. */
  readonly targetLanguageName = computed(() =>
    this.lang.t(this.lang.language() === 'ar' ? 'header.languageNameEn' : 'header.languageNameAr'),
  );
  readonly zoomLabel = computed(() =>
    this.lang.t(this.layout.zoomDirection() === 'in' ? 'header.zoomIn' : 'header.zoomOut'),
  );
  /** The bell's accessible name carries the badge so it is not colour-only. */
  readonly bellLabel = computed(() => {
    const label = this.lang.t('header.notifications');
    const badge = this.alerts.badge();
    return badge ? `${label} (${badge})` : label;
  });
  private readonly popover = viewChild.required<Popover>('notifications');

  openNotifications(event: Event): void {
    this.popover().toggle(event);
  }

  /** Every time the dropdown opens it asks for the first page again. */
  refreshNotifications(): void {
    this.alerts.load();
  }

  closeNotifications(): void {
    this.popover().hide();
  }
}
