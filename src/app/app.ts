import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { Toast } from 'primeng/toast';

import { LanguageService } from './core/services/language.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Toast],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private shown = this.language.language();

  constructor() {
    effect(() => {
      const next = this.language.language();
      if (next === this.shown) {
        return;
      }
      this.shown = next;
      const url = this.router.url;
      setTimeout(() => {
        if (this.destroyRef.destroyed) {
          return;
        }
        void this.router
          .navigateByUrl('/', { skipLocationChange: true })
          .then(() => this.router.navigateByUrl(url, { replaceUrl: true }))
          .catch(() => undefined);
      });
    });
  }
}
