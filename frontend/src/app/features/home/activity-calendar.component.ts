import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  signal,
  viewChildren,
} from '@angular/core';
import type { DailyActivity } from '../../core/models';

const month = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

/** Treat local date labels as UTC for calendar arithmetic through DST and year boundaries. */
export function activityCalendar(activity: DailyActivity[], today: Date) {
  const counts = new Map(activity.map((day) => [day.date, day]));
  const date = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  const length = 52 * 7 + today.getDay() + 1;
  date.setUTCDate(date.getUTCDate() - length + 1);
  const months: { label: string; column: number }[] = [];
  let activeDays = 0;
  const days = Array.from({ length }, (_, index) => {
    const key = date.toISOString().slice(0, 10);
    const { designs, checks } = counts.get(key) ?? { designs: 0, checks: 0 };
    const total = designs + checks;
    if (total) activeDays++;
    // Label the week containing the first of the month. The label needs two columns.
    if (date.getUTCDate() === 1) {
      months.push({ label: month.format(date), column: Math.min(52, Math.floor(index / 7) + 1) });
    }
    const label = `${fullDate.format(date)} · ${designs} design${
      designs === 1 ? '' : 's'
    } edited · ${checks} check${checks === 1 ? '' : 's'}`;
    date.setUTCDate(date.getUTCDate() + 1);
    return { key, label, intensity: Math.min(total, 4) };
  });
  return { days, months, activeDays };
}

@Component({
  selector: 'app-activity-calendar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './activity-calendar.component.html',
  styleUrl: './activity-calendar.component.scss',
})
export class ActivityCalendar {
  readonly activity = input.required<DailyActivity[]>();
  readonly calendar = computed(() => activityCalendar(this.activity(), new Date()));
  readonly selected = signal<number | null>(null);
  readonly hovered = signal<number | null>(null);
  readonly current = computed(() => this.selected() ?? this.calendar().days.length - 1);
  private readonly cells = viewChildren<ElementRef<HTMLButtonElement>>('cell');

  navigate(event: KeyboardEvent, index: number): void {
    const last = this.cells().length - 1;
    const targets: Record<string, number> = {
      ArrowUp: index - 1,
      ArrowDown: index + 1,
      ArrowLeft: index - 7,
      ArrowRight: index + 7,
      Home: 0,
      End: last,
    };
    const next = targets[event.key];
    if (next === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    this.hovered.set(null);
    this.cells()[Math.max(0, Math.min(last, next))].nativeElement.focus();
  }
}
