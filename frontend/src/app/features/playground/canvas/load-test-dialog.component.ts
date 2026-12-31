import { DecimalPipe } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { AppIcon } from '../../../shared/app-icon.component.js';
import { PlaygroundStore } from '../state/playground.store.js';
import { diagramItems } from './diagram-items.js';
import { canCache, CONCURRENCY, simulateLoad } from './load-test.js';
import { requestStart, routesFrom } from './routes.js';

@Component({
  selector: 'app-load-test-dialog',
  host: { '(keydown)': '$event.stopPropagation()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppIcon, DecimalPipe],
  templateUrl: './load-test-dialog.component.html',
  styleUrl: './load-test-dialog.component.scss',
})
export class LoadTestDialogComponent implements AfterViewInit {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly dismiss = output<void>();
  private readonly store = inject(PlaygroundStore);
  private readonly nodes = this.store.nodes();
  private readonly edges = this.store.edges();
  private readonly items = diagramItems(this.nodes, this.store.catalog());
  readonly byId = new Map(this.items.map((item) => [item.id, item]));
  private readonly senders = new Set(this.edges.map((edge) => edge.sourceNodeId));
  readonly sources = this.items.filter((item) => this.senders.has(item.id));
  readonly source = signal(requestStart(this.nodes, this.edges)!);
  private readonly routes = computed(() => routesFrom(this.nodes, this.edges, this.source()));
  readonly destinations = computed(() =>
    this.items.filter(({ id }) => id !== this.source() && this.routes().reaches(id)),
  );
  readonly destination = signal(this.routes().farthest!);
  readonly traffic = signal(500);
  readonly hits = signal(0);
  readonly instances = signal(new Map<string, number>());
  readonly concurrency = CONCURRENCY;
  readonly maxInstances = 20;
  readonly baseCost = this.items.reduce((sum, item) => sum + (item.component?.costPerHr ?? 0), 0);
  private readonly steps = computed(() =>
    this.routes()
      .stepsTo(this.destination())
      .map((step) => ({
        ...step,
        component: this.byId.get(step.id)!.component!,
      })),
  );
  readonly hasCache = computed(() => this.steps().some(canCache));
  readonly original = computed(() => simulateLoad(this.steps(), this.traffic()));
  readonly result = computed(() =>
    simulateLoad(this.steps(), this.traffic(), this.instances(), this.hits()),
  );
  readonly changed = computed(() => this.hits() > 0 || this.instances().size > 0);

  ngAfterViewInit(): void {
    this.dialog().nativeElement.showModal();
  }

  changeSource(id: string): void {
    this.source.set(id);
    this.changeDestination(this.routes().farthest!);
  }

  changeDestination(id: string): void {
    this.destination.set(id);
    this.reset();
  }

  scale(id: string, count: number): void {
    if (count < 1 || count > this.maxInstances) return;
    const next = new Map(this.instances());
    if (count === 1) next.delete(id);
    else next.set(id, count);
    this.instances.set(next);
  }

  reset(): void {
    this.instances.set(new Map());
    this.hits.set(0);
  }

  close(): void {
    this.dialog().nativeElement.close();
    this.dismiss.emit();
  }
}
