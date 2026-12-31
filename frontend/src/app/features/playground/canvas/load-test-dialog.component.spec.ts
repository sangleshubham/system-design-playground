import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { exampleGraph, examples } from '../../sandbox/templates.js';
import { PlaygroundStore } from '../state/playground.store.js';
import { FlowToolsComponent } from './flow-tools.component.js';

describe('Load test on the canvas', () => {
  let store: PlaygroundStore;
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal ??= function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function () {
      this.open = false;
    };
    TestBed.configureTestingModule({ imports: [FlowToolsComponent], providers: [PlaygroundStore] });
    store = TestBed.inject(PlaygroundStore);
    const graph = exampleGraph(examples[0]);
    store.setCatalog(
      ['client', 'load-balancer', 'web-server', 'sql-database'].map((id, i) => ({
        id,
        name: id,
        category: 'compute',
        tech: '',
        description: '',
        icon: 'cube',
        latencyMs: [0, 5, 25, 20][i],
        costPerHr: [0, 0.3, 0.4, 0.5][i],
      })),
    );
    store.nodes.set(graph.nodes);
    store.edges.set(graph.edges);
    store.stickyNotes.set(graph.notes);
    store.setSelection({ nodes: ['node-2'], edges: [] });
  });

  function open() {
    const fixture = TestBed.createComponent(FlowToolsComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const click = (label: string) => {
      Array.from(root.querySelectorAll('button'))
        .find(
          (button) => (button.getAttribute('aria-label') ?? button.textContent.trim()) === label,
        )!
        .click();
      fixture.detectChanges();
    };
    click('Load test');
    return { root, click, fixture };
  }

  it('changes capacity, compares cost, resets and leaves the original design and selection alone', () => {
    const original = structuredClone(store.toUpsertRequest());
    const { root, click } = open();
    click('Traffic spike');
    expect(root.querySelector('.loss b')?.textContent).toBe('SQL Database');
    expect(root.textContent).toContain('drops 500 req/s');
    click('Try 2 instances');
    expect(root.textContent).toContain('All requests served');
    expect(root.textContent).toContain('$2.10');
    expect(root.querySelector('.delta')?.textContent).toContain('1,000 req/s');
    click('Reset changes');
    expect(root.textContent).toContain('drops 500 req/s');
    click('Add instance of SQL Database');
    click('Close load test');
    expect(root.querySelector('dialog')).toBeNull();
    expect(store.toUpsertRequest()).toEqual(original);
    expect(store.selection().nodes).toEqual(['node-2']);
    expect(store.canUndo()).toBe(false);
    click('Load test');
    expect(root.querySelector('.delta')).toBeNull();
    expect(root.querySelector('input')?.value).toBe('500');
  });

  it('scales one named replica and resets the experiment on changing routes', () => {
    store.nodes.update((nodes) =>
      nodes.map((node) =>
        node.componentId === 'web-server' ? { ...node, displayName: 'Server' } : node,
      ),
    );
    const { root, click, fixture } = open();
    click('Add instance of Server #3');
    expect(root.querySelectorAll('.scale b')[1].textContent).toBe('2×');
    expect(root.querySelectorAll('.scale b')[2].textContent).toBe('1×');
    const [from, to] = root.querySelectorAll('select');
    from.value = 'node-3';
    from.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(to.options.length).toBe(1);
    expect(to.value).toBe('node-4');
    expect(root.querySelector('.delta')).toBeNull();
    expect(root.querySelectorAll('li')).toHaveLength(2);
  });
});
