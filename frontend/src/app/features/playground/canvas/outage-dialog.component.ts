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
import { diagramItems } from './diagram-items.js';
import { PlaygroundStore } from '../state/playground.store.js';
import { requestStart, routesFrom } from './routes.js';

@Component({
  selector: 'app-outage-dialog',
  host: { '(keydown)': '$event.stopPropagation()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppIcon],
  templateUrl: './outage-dialog.component.html',
  styleUrl: './outage-dialog.component.scss',
})
export class OutageDialogComponent implements AfterViewInit {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly dismiss = output<void>();

  // The modal runs against the diagram at open time. Nothing goes into undo or autosave.
  private readonly store = inject(PlaygroundStore);
  private readonly nodes = this.store.nodes();
  private readonly edges = this.store.edges();
  readonly items = diagramItems(this.nodes, this.store.catalog());
  private readonly names = new Map(this.items.map((item) => [item.id, item.name]));
  readonly source = signal(requestStart(this.nodes, this.edges)!);
  private readonly baseline = computed(() => routesFrom(this.nodes, this.edges, this.source()));
  readonly destination = signal(this.baseline().farthest!);
  readonly offline = signal(new Set<string>());
  private readonly current = computed(() =>
    this.offline().size
      ? routesFrom(this.nodes, this.edges, this.source(), this.offline())
      : this.baseline(),
  );

  private status(id: string) {
    if (this.offline().has(id)) return 'Offline';
    if (this.source() === id) return 'Source';
    if (this.current().reaches(id)) return 'Reachable';
    return this.baseline().reaches(id) ? 'Cut off' : 'No initial path';
  }

  readonly rows = computed(() =>
    this.items.map((item) => ({ ...item, status: this.status(item.id) })),
  );
  readonly cutOff = computed(() => this.rows().filter((row) => row.status === 'Cut off').length);

  private routeTitle(before: string[], now: string[]) {
    if (!before.length) return 'No initial route';
    if (this.offline().has(this.source())) return 'Source offline';
    if (this.offline().has(this.destination())) return 'Destination offline';
    if (!now.length) return 'Route blocked';
    return before.some((id, i) => now[i] !== id) ? 'Rerouted' : 'Route available';
  }

  readonly route = computed(() => {
    const before = this.baseline().pathTo(this.destination());
    const now = this.current().pathTo(this.destination());
    const names = (id: string) => this.names.get(id)!;
    return {
      title: this.routeTitle(before, now),
      path: now.map(names),
      previous: before.some((id) => this.offline().has(id)) ? before.map(names).join(' → ') : '',
    };
  });

  ngAfterViewInit(): void {
    this.dialog().nativeElement.showModal();
  }

  changeSource(id: string): void {
    if (id === this.destination()) this.destination.set(this.source());
    this.source.set(id);
  }

  changeDestination(id: string): void {
    if (id === this.source()) this.source.set(this.destination());
    this.destination.set(id);
  }

  toggle(id: string): void {
    const next = new Set(this.offline());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.offline.set(next);
  }

  restoreAll(): void {
    this.offline.set(new Set());
  }

  close(): void {
    this.dialog().nativeElement.close();
    this.dismiss.emit();
  }
}
