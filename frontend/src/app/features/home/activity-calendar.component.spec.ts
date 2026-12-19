import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ActivityCalendar, activityCalendar } from './activity-calendar.component';

describe('ActivityCalendar', () => {
  it('shows local dates for 53 weeks through today, including Feb 29 and no future cells', () => {
    const chart = activityCalendar(
      [
        { date: '2024-02-28', designs: 0, checks: 1 },
        { date: '2024-02-29', designs: 1, checks: 1 },
        { date: '2024-03-01', designs: 3, checks: 4 },
      ],
      new Date(2024, 2, 3, 0, 1),
    );
    expect(chart.days.length).toBe(52 * 7 + 1);
    expect(chart.days[0].key).toBe('2023-03-05');
    expect(chart.days.at(-1)?.key).toBe('2024-03-03');
    expect(chart.activeDays).toBe(3);
    expect(chart.days.slice(-5).map((day) => day.intensity)).toEqual([1, 2, 4, 0, 0]);
    expect(chart.days.at(-4)?.label).toBe('Feb 29, 2024 · 1 design edited · 1 check');
    expect(chart.months.at(-1)?.label).toBe('Mar');
  });

  it('uses one tab stop and shows date details when navigating by day, week and boundaries', () => {
    const fixture = TestBed.createComponent(ActivityCalendar);
    fixture.componentRef.setInput('activity', []);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const cells = Array.from(root.querySelectorAll('button'));
    const today = cells[cells.length - 1];
    const press = (key: string) => {
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key }));
      fixture.detectChanges();
    };
    expect(cells.filter((cell) => cell.tabIndex === 0)).toEqual([today]);
    today.focus();
    press('ArrowLeft');
    expect(document.activeElement).toBe(cells[cells.length - 8]);
    press('ArrowUp');
    const day = cells[cells.length - 9];
    expect(document.activeElement).toBe(day);
    expect(root.querySelector('footer')?.textContent).toContain(day.getAttribute('aria-label'));
    press('Home');
    expect(document.activeElement).toBe(cells[0]);
    press('End');
    expect(document.activeElement).toBe(today);
  });
});
