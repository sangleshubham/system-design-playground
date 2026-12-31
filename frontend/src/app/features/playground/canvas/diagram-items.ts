import type { Component, DesignNode } from '../../../core/models.js';
import { componentIconName } from '../../../shared/component-icon.registry.js';

/** Keep component labels consistent between experiments, even for unnamed duplicates. */
export function diagramItems(nodes: DesignNode[], catalog: Component[]) {
  const components = new Map(catalog.map((component) => [component.id, component]));
  const counts = new Map<string, number>();
  for (const { displayName } of nodes) {
    counts.set(displayName, (counts.get(displayName) ?? 0) + 1);
  }
  return nodes.map(({ id, componentId, displayName }, index) => {
    const component = components.get(componentId);
    return {
      id,
      component,
      name: counts.get(displayName)! > 1 ? displayName + ' #' + (index + 1) : displayName,
      icon: component ? componentIconName(component.icon, component.category) : 'cube',
    };
  });
}
