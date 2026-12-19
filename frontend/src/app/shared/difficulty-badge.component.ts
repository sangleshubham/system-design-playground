import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { Difficulty } from '../core/models.js';

/** Color-coded difficulty chip (easy-green … legendary-purple). */
@Component({
  selector: 'app-difficulty-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="badge" [attr.data-difficulty]="difficulty()">{{ difficulty() }}</span>`,
  styles: [
    `
      .badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 3px 9px;
        border-radius: 999px;
        font-size: 0.72rem;
        font-weight: 700;
        text-transform: capitalize;
        letter-spacing: 0.02em;
        color: var(--tone);
        background: color-mix(in srgb, var(--tone) 10%, var(--surface-0));
      }
      .badge::before {
        content: '';
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: currentColor;
      }
      .badge[data-difficulty='easy'] {
        --tone: var(--difficulty-easy);
      }
      .badge[data-difficulty='medium'] {
        --tone: var(--difficulty-medium);
      }
      .badge[data-difficulty='hard'] {
        --tone: var(--difficulty-hard);
      }
      .badge[data-difficulty='expert'] {
        --tone: var(--difficulty-expert);
      }
      .badge[data-difficulty='legendary'] {
        --tone: var(--difficulty-legendary);
      }
    `,
  ],
})
export class DifficultyBadge {
  readonly difficulty = input.required<Difficulty>();
}
