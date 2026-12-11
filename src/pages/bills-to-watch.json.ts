/**
 * The latest tracked bills, for the panel beside the posts on the community forum.
 * Same order as the front page: the most recent official action first.
 */
import type { APIRoute } from 'astro';
import { getTrackerItems } from '../lib/tracker-data';
import { site } from '../site.config';

export const GET: APIRoute = async () => {
  const items = await getTrackerItems();
  const when = (i: (typeof items)[number]) => i.latestAction?.date ?? i.introducedDate ?? '';
  const bills = items
    .filter((i) => i.type === 'bill')
    .sort((a, b) => when(b).localeCompare(when(a)))
    .slice(0, 3)
    .map((i) => ({ number: i.number, title: i.title, status: i.statusLabel, url: `${site.url}/policy-tracker/${i.id}/` }));
  return new Response(JSON.stringify(bills), { headers: { 'content-type': 'application/json' } });
};
