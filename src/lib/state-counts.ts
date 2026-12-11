import type { TrackerItem } from './legislation';
import { STATES } from './legislation';
import { TILE } from '../data/legislatures';

export function stateCounts(items: TrackerItem[]) {
  const counts: Record<string, { total: number; law: number; active: number }> = {};
  for (const i of items) {
    if (i.jurisdiction === 'federal') continue;
    const c = (counts[i.jurisdiction] ??= { total: 0, law: 0, active: 0 });
    c.total++;
    if (i.force === 'law') c.law++;
    if (i.group === 'active') c.active++;
  }
  return counts;
}

export const mapStateNames = Object.fromEntries(Object.keys(TILE).map((s) => [s, STATES[s]]));
