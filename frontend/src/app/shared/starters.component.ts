import { Component, ChangeDetectionStrategy, output } from '@angular/core';
import { AppIcon } from './app-icon.component';
import { DifficultyBadge } from './difficulty-badge.component';

@Component({
  selector: 'app-starters',
  imports: [AppIcon, DifficultyBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (item of examples; track item.id) {
      <button (click)="choose.emit(item.id)" [style.--tint]="item.color">
        <span class="heading">
          <app-icon [name]="item.icon" class="topic" />
          <app-difficulty-badge [difficulty]="item.difficulty" />
        </span>
        <strong>{{ item.name }} <app-icon name="arrow" /></strong>
        <span class="copy">{{ item.description }}</span>
      </button>
    }
  `,
  styles: [
    `
      :host {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 18px;
      }
      button {
        display: flex;
        flex-direction: column;
        text-align: left;
        padding: 22px 24px;
        border: 1px solid var(--border);
        border-radius: 14px;
        background: var(--surface-0);
      }
      button:hover {
        transform: translateY(-3px);
        box-shadow: var(--shadow-elevated);
        border-color: var(--border-strong);
      }
      .heading,
      strong {
        display: flex;
        align-items: center;
        justify-content: space-between;
        width: 100%;
      }
      .topic {
        font-size: 24px;
        border-radius: 12px;
        background: color-mix(in srgb, var(--tint) 14%, var(--surface-0));
        color: color-mix(in srgb, var(--tint), var(--ink) 15%);
        width: 46px;
        height: 46px;
      }
      strong {
        font-size: 20px;
        margin: 18px 0 6px;
        letter-spacing: -0.035em;
      }
      strong app-icon {
        font-size: 18px;
        transition: transform 0.2s;
      }
      button:hover strong app-icon {
        transform: translateX(4px);
      }
      .copy {
        color: var(--muted);
        font-size: 14px;
        line-height: 1.55;
      }
      @media (max-width: 800px) {
        :host {
          grid-template-columns: 1fr;
        }
        button {
          padding: 18px;
        }
        strong {
          margin-top: 12px;
        }
      }
    `,
  ],
})
export class Starters {
  readonly choose = output<string>();
  readonly examples = [
    {
      id: 'level-1',
      name: 'The Static App',
      icon: 'monitor',
      color: '#f45a27',
      difficulty: 'easy',
      description: 'Serve a portfolio from the nearest CDN and keep traffic away from the origin.',
    },
    {
      id: 'level-2',
      name: 'The 3-Tier Web App',
      icon: 'layers',
      color: '#228e79',
      difficulty: 'easy',
      description: 'Split traffic across web servers and keep the database behind the app.',
    },
    {
      id: 'level-3',
      name: 'URL Shortener',
      icon: 'link',
      color: '#8159db',
      difficulty: 'medium',
      description: 'Turn long links into short codes and cache the most popular redirects.',
    },
  ] as const;
}
