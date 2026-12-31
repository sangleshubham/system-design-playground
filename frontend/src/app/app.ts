import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
  ElementRef,
} from '@angular/core';
import { AppIcon } from './shared/app-icon.component';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ThemeService } from './core/theme.service';
import { KeyService } from './core/key.service';
import { groupKey, maskKey } from './core/key-format';
import { ToastHost } from './shared/toast-host.component';

@Component({
  selector: 'app-root',
  host: { '(document:click)': 'outside($event)' },
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ToastHost, AppIcon],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly theme = inject(ThemeService);
  protected readonly keys = inject(KeyService);
  private readonly router = inject(Router);

  protected readonly menu = viewChild<ElementRef<HTMLDetailsElement>>('menu');
  protected readonly copyStatus = signal('Copy key');
  protected inLab() {
    return this.router.url.startsWith('/playground/');
  }
  protected editor() {
    return this.inLab() || this.router.url.startsWith('/sandbox/');
  }
  protected outside(event: Event) {
    const menu = this.menu()?.nativeElement;
    if (menu?.open && !menu.contains(event.target as Node)) menu.open = false;
  }
  protected jump(event: Event) {
    event.preventDefault();
    document.getElementById('challenges')?.scrollIntoView();
  }
  protected async copyKey() {
    const key = this.keys.key();
    if (!key) return;
    try {
      await navigator.clipboard.writeText(groupKey(key));
      this.copyStatus.set('Copied');
    } catch {
      this.copyStatus.set('Clipboard blocked');
    }
  }

  /** Masked stub for the workspace menu — last 4 characters only, never the full key (FR-005). */
  protected readonly maskedKey = computed(() => {
    const key = this.keys.key();
    return key ? maskKey(key) : '';
  });

  /** Forget the key on this device and return to the gate. No server call (FR-005). */
  protected switchKey(): void {
    this.keys.clear();
    void this.router.navigate(['/welcome']);
  }
}
