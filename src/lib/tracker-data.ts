import { getCollection, type CollectionEntry } from 'astro:content';
import {
  STATUS_LABEL,
  POSITION_LABEL,
  statusGroup,
  legalForce,
  jurisdictionLabel,
  isPublishable,
  type TrackerItem,
} from './legislation';

export type LegEntry = CollectionEntry<'legislation'>;

export async function getLegislation(): Promise<LegEntry[]> {
  return getCollection('legislation');
}

export function toTrackerItem(e: LegEntry): TrackerItem {
  const d = e.data;
  const analysis = d.analysis && isPublishable(d.analysis.review) ? d.analysis : null;
  return {
    id: e.id,
    jurisdiction: d.jurisdiction,
    jurisdictionLabel: jurisdictionLabel(d.jurisdiction),
    type: d.type,
    chamber:
      d.jurisdiction !== 'federal'
        ? null
        : d.type !== 'bill'
          ? 'Executive'
          : /senate/i.test(d.chamberOrigin ?? '') || /^S\./.test(d.number)
            ? 'Senate'
            : 'House',
    number: d.number,
    session: d.session,
    title: d.title,
    sponsors: d.sponsors.map((s) => s.name).join(', '),
    introducedDate: d.introducedDate ?? null,
    status: d.status,
    statusLabel: STATUS_LABEL[d.status],
    group: statusGroup(d.status),
    force: legalForce(d.status),
    latestAction: d.latestAction ?? null,
    topics: d.topics,
    summary: d.factualSummary,
    verifiedAt: d.verifiedAt,
    position: analysis ? POSITION_LABEL[analysis.position] : null,
  };
}

export async function getTrackerItems() {
  return (await getLegislation()).map(toTrackerItem);
}

export function latestVerified(items: { verifiedAt: string }[]) {
  return items.map((i) => i.verifiedAt).sort().at(-1) ?? null;
}
