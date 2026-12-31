import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { exampleGraph, examples } from '../../sandbox/templates.js';
import { PlaygroundStore } from '../state/playground.store.js';
import { OutageDialogComponent } from './outage-dialog.component.js';

describe('Outage test', () => {
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal ??= function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function () {
      this.open = false;
    };
    TestBed.configureTestingModule({
      imports: [OutageDialogComponent],
      providers: [PlaygroundStore],
    });
    const store = TestBed.inject(PlaygroundStore);
    const graph = exampleGraph(examples[0]);
    store.nodes.set(graph.nodes);
    store.edges.set(graph.edges);
    store.stickyNotes.set(graph.notes);
  });

  function open() {
    const fixture = TestBed.createComponent(OutageDialogComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    return {
      root,
      click(label: string) {
        root.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!.click();
        fixture.detectChanges();
      },
      choose(index: number, id: string) {
        const select = root.querySelectorAll('select')[index];
        select.value = id;
        select.dispatchEvent(new Event('change'));
        fixture.detectChanges();
      },
    };
  }

  it('compares routes under multiple failures without editing the design or its history', () => {
    const store = TestBed.inject(PlaygroundStore);
    const original = structuredClone(store.toUpsertRequest());
    const { root, click } = open();
    const path = () => root.querySelector('ol')?.textContent;
    expect(path()).toContain('Server A');
    click('Stop Server A');
    expect(path()).toContain('Server B');
    expect(root.querySelector('.result p')?.textContent).toContain('Server A');
    click('Stop Server B');
    expect(path()).toBeUndefined();
    expect(root.textContent).toContain('2 offline · 1 cut off');
    expect(root.querySelector('.lost')?.textContent).toContain('SQL Database');
    click('Restore Server A');
    expect(path()).toContain('Server A');
    click('Close outage test');
    expect(root.querySelector('dialog')!.open).toBe(false);
    expect(store.toUpsertRequest()).toEqual(original);
    expect(store.canUndo()).toBe(false);
  });

  it('distinguishes pre-existing gaps, reversed paths and offline endpoints', () => {
    const { root, click, choose } = open();
    choose(0, 'node-4');
    expect(root.textContent).toContain('No initial route');
    expect(root.querySelectorAll('select')[1].value).toBe('node-0');
    click('Stop Server A');
    expect(root.textContent).toContain('1 offline · 0 cut off');
    choose(1, 'node-4');
    expect(root.textContent).toContain('Rerouted');
    click('Stop SQL Database');
    expect(root.textContent).toContain('Destination offline');
    click('Stop Client');
    expect(root.textContent).toContain('Source offline');
  });

  it('can stop one of two identically named nodes', () => {
    const store = TestBed.inject(PlaygroundStore);
    store.nodes.update((nodes) =>
      nodes.map((node) =>
        node.componentId === 'web-server' ? { ...node, displayName: 'Web' } : node,
      ),
    );
    const { root, click } = open();
    click('Stop Web #3');
    expect(root.querySelector('ol')?.textContent).toContain('Web #4');
  });
});
