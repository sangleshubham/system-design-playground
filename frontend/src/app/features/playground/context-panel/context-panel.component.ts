import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  ElementRef,
  afterRenderEffect,
  linkedSignal,
} from '@angular/core';
import { liveGuidance, prerequisites } from './live-guidance.js';
import { PlaygroundStore } from '../state/playground.store.js';
import { AppIcon } from '../../../shared/app-icon.component.js';
import type { Mission, ResourceKind } from '../../../core/models.js';

const TABS = ['Missions', 'Brief', 'Read'] as const;
type PanelTab = (typeof TABS)[number];

const RESOURCE_GROUPS: { kind: ResourceKind; title: string }[] = [
  { kind: 'article', title: 'Articles' },
  { kind: 'video', title: 'Videos' },
  { kind: 'paper', title: 'Papers' },
  { kind: 'discussion', title: 'Discussions' },
  { kind: 'course', title: 'Courses' },
];

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

@Component({
  selector: 'app-context-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppIcon],
  templateUrl: './context-panel.component.html',
  styleUrl: './context-panel.component.scss',
})
export class ContextPanelComponent {
  readonly store = inject(PlaygroundStore);

  readonly tabs = TABS;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly level = this.store.level;
  readonly missionStates = this.store.missionStates;
  readonly missionProgress = this.store.missionProgress;
  readonly revealedHintCount = this.store.revealedHintCount;

  readonly activeTab = linkedSignal({
    source: computed(() => this.level()?.id),
    computation: (): PanelTab => 'Missions',
  });

  readonly nextMission = computed(
    () => this.missionStates().find((s) => !s.mission.bonus && !s.satisfied)?.mission.id,
  );

  readonly warning = computed(() => {
    const level = this.level();
    if (!level) return;
    return liveGuidance(level, this.store.nodes(), this.store.edges(), !this.nextMission(), (id) =>
      this.name(id),
    );
  });

  // Follow progress automatically while allowing learners to inspect other steps.
  readonly expanded = linkedSignal({
    source: computed(() => [this.level()?.id, this.nextMission()] as const, {
      equal: (a, b) => a[0] === b[0] && a[1] === b[1],
    }),
    computation: ([, next]) => next,
  });

  readonly hintsVisible = linkedSignal({
    source: computed(() => this.level()?.id),
    computation: () => false,
  });

  constructor() {
    afterRenderEffect(() => {
      if (this.activeTab() !== 'Missions') return;
      const selected = this.expanded() ? '.step[aria-expanded="true"]' : '.checks';
      if (!this.expanded() && this.nextMission()) return;
      this.host.nativeElement
        .querySelector<HTMLElement>(selected)
        ?.scrollIntoView?.({ block: 'nearest' });
    });
  }

  name(id: string): string {
    return this.store.component(id)?.name ?? id;
  }

  instruction(mission: Mission): string {
    if (mission.kind === 'add') return this.store.component(mission.componentId)?.description ?? '';
    const { fromComponentId: from, toComponentId: to } = mission;
    const { additions, both } = prerequisites(mission, this.level(), this.store.nodes(), (id) =>
      this.name(id),
    );
    if (additions) return additions + (both ? ' Connect both copies.' : '');
    const reversed = this.store.edges().some((edge) => {
      const source = this.store.nodes().find((node) => node.id === edge.sourceNodeId);
      const target = this.store.nodes().find((node) => node.id === edge.targetNodeId);
      return source?.componentId === to && target?.componentId === from;
    });
    if (reversed) return 'The existing connection runs the other way. Check the arrow direction.';
    return 'Select the solid output dot, then the hollow input dot.';
  }

  readonly tips = computed(() => this.level()?.tips ?? []);
  readonly resources = computed(() => this.level()?.resources ?? []);
  readonly resourceGroups = computed(() =>
    RESOURCE_GROUPS.map((group) => ({
      ...group,
      resources: this.resources()
        .filter((resource) => resource.kind === group.kind)
        .map((resource) => ({
          ...resource,
          host: hostOf(resource.url),
        })),
    })).filter((group) => group.resources.length > 0),
  );

  readonly narrativeParagraphs = computed(() =>
    (this.level()?.narrative ?? '')
      .split('\n\n')
      .map((p) => p.trim())
      .filter(Boolean),
  );

  readonly budgetLabel = computed(() => {
    const b = this.level()?.specs.budgetPerHr;
    return b === undefined ? '' : `$${b.toFixed(2)}/hr limit`;
  });

  readonly revealedHints = computed(() => {
    const level = this.level();
    if (!level) return [];
    return level.hints.slice(0, this.revealedHintCount());
  });

  readonly hasMoreHints = computed(() => {
    const level = this.level();
    return level ? this.revealedHintCount() < level.hints.length : false;
  });

  revealHint(): void {
    this.store.revealNextHint();
  }

  toggleHints(): void {
    this.hintsVisible.update((open) => !open);
    if (this.hintsVisible() && !this.revealedHintCount()) this.revealHint();
  }

  onTabKeydown(event: KeyboardEvent, index: number): void {
    const last = TABS.length - 1;
    const next = {
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    this.activeTab.set(TABS[next]);
    this.host.nativeElement.querySelectorAll<HTMLButtonElement>('[role=tab]')[next].focus();
  }
}
