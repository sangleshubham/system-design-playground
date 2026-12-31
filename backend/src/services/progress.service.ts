/**
 * Progress orchestration over a workspace's progress row (feature 005): the resume pointer
 * and atomic completion on a passing attempt. Completion is monotonic — re-running a passed
 * level never revokes it (data-model.md § Progress, FR-024). Every level is always open
 * (feature 007 removed the unlock chain); passing only marks a level complete. Every method
 * is scoped to the caller's workspace (resolved from res.locals by the auth middleware).
 */
import type { DbContext } from '../db/database.js';
import type { Level, Progress } from '../models/index.js';

export class ProgressService {
  constructor(private readonly db: DbContext) {}

  get(workspaceId: string): Progress {
    return this.db.progress.get(workspaceId);
  }

  /** Group by the viewer's calendar day, including daylight saving changes. */
  dailyActivity(workspaceId: string, calendar: Intl.DateTimeFormat) {
    const today = calendar.format(new Date());
    // Use UTC arithmetic on local date labels so every week contains seven dates.
    const start = new Date(today);
    start.setUTCDate(start.getUTCDate() - start.getUTCDay() - 52 * 7);
    const firstDay = start.toISOString().slice(0, 10);
    // Fetch a UTC day of padding for users east of Greenwich.
    start.setUTCDate(start.getUTCDate() - 1);
    const days = new Map<string, { designs: Set<string>; checks: number }>();
    for (const event of this.db.progress.activitySince(workspaceId, start.toISOString())) {
      const date = calendar.format(new Date(event.timestamp));
      if (date < firstDay || date > today) continue;
      const day = days.get(date) ?? { designs: new Set<string>(), checks: 0 };
      if (event.designId === null) day.checks++;
      else day.designs.add(event.designId);
      days.set(date, day);
    }
    return Array.from(days, ([date, day]) => ({
      date,
      designs: day.designs.size,
      checks: day.checks,
    })).sort((a, b) => a.date.localeCompare(b.date));
  }

  /** Update the resume pointer (FR-029). */
  touch(workspaceId: string, levelId: string): void {
    this.db.progress.update(workspaceId, (p) => ({ ...p, lastTouchedLevelId: levelId }));
  }

  /** Record a passing attempt: mark the level complete (idempotent, transactional). */
  recordPass(workspaceId: string, level: Level): void {
    this.db.progress.update(workspaceId, (p) =>
      p.completedLevelIds.includes(level.id)
        ? p
        : { ...p, completedLevelIds: [...p.completedLevelIds, level.id] },
    );
  }
}
