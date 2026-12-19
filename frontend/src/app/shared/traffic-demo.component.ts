import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { AppIcon } from './app-icon.component';

/** Two healthy servers get alternating requests. A failed health check takes B out of rotation. */
@Component({
  selector: 'app-traffic-demo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppIcon],
  templateUrl: './traffic-demo.component.html',
  styleUrl: './traffic-demo.component.scss',
})
export class TrafficDemo {
  readonly offline = signal(false);
  readonly paused = signal(false);
  readonly racks = [
    { x: 424, y: 114, name: 'Server A' },
    { x: 424, y: 290, name: 'Server B' },
  ];
  // Each track is a complete route through the isometric network, in SVG user units.
  readonly routes = ['M80 286 L248 202 424 114 600 202', 'M80 286 L248 202 424 290 600 202'];
}
