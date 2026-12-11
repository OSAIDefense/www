#!/usr/bin/env node
/**
 * All-in-one state feed: AI-related bills in all 50 state legislatures + DC.
 *
 *   Source: Open States API v3 (https://v3.openstates.org/), which collects
 *   bills from each legislature's official website. Every item links to
 *   the official legislature page Open States scraped it from.
 *
 * Writes public/data/feed/states.json. Facts only, unreviewed.
 *
 * Env: OPENSTATES_API_KEY (required; free at https://open.pluralpolicy.com/accounts/profile/),
 *      SINCE (ISO date; default two years ago).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { noEmDash } from '../lib/text.mjs';
import { join } from 'node:path';

const KEY = process.env.OPENSTATES_API_KEY;
const OUT = join(process.cwd(), 'public', 'data', 'feed');
const since = process.env.SINCE || new Date(Date.now() - 730 * 864e5).toISOString().slice(0, 10);
const QUERIES = ['"artificial intelligence"', '"machine learning"', 'deepfake', '"automated decision"', '"algorithmic discrimination"', 'chatbot'];
const STATES = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware',
  DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa',
  KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota',
  MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey',
  NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon',
  PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah',
  VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(params) {
  const url = `https://v3.openstates.org/bills?${params}`;
  for (let t = 0; t < 4; t++) {
    const res = await fetch(url, { headers: { 'X-API-KEY': KEY } });
    if (res.status === 429) {
      await sleep(10000 * (t + 1));
      continue;
    }
    if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
    await sleep(1100);
    return res.json();
  }
  throw new Error('rate limited');
}

function stage(b) {
  const cls = (b.latest_action_description ?? '').toLowerCase();
  if (/signed|chaptered|became law|enacted|approved by governor|act no\./.test(cls)) return 'enacted';
  if (/veto/.test(cls)) return 'vetoed';
  if (/failed|died|withdrawn|indefinitely postponed|tabled/.test(cls)) return 'failed';
  if (b.latest_passage_date) return 'passed-one';
  if (/committee|referred|reported/.test(cls)) return 'in-committee';
  return 'introduced';
}

async function main() {
  if (!KEY) {
    console.log('OPENSTATES_API_KEY not set: writing an empty state feed (the site shows a notice instead).');
    await mkdir(OUT, { recursive: true });
    await writeFile(join(OUT, 'states.json'), JSON.stringify({ pending: true, generatedAt: new Date().toISOString(), items: [] }));
    return;
  }
  const items = new Map();
  for (const [code, name] of Object.entries(STATES)) {
    let n = 0;
    for (const q of QUERIES) {
      let page = 1;
      let max = 1;
      do {
        const p = new URLSearchParams({ jurisdiction: name, q, action_since: since, per_page: '20', page: String(page), sort: 'latest_action_desc' });
        p.append('include', 'sources');
        p.append('include', 'sponsorships');
        try {
          const d = await get(p.toString());
          max = Math.min(d.pagination?.max_page ?? 1, 15);
          for (const b of d.results ?? []) {
            if (items.has(b.id)) continue;
            const official = (b.sources ?? []).find((s) => !/openstates/.test(s.url))?.url ?? null;
            const primary = (b.sponsorships ?? []).find((s) => s.primary) ?? b.sponsorships?.[0];
            items.set(b.id, {
              id: b.id,
              j: code,
              chamber: b.from_organization?.classification === 'upper' ? 'Senate' : b.from_organization?.classification === 'lower' ? 'House' : b.from_organization?.name ?? null,
              kind: (b.classification ?? []).includes('resolution') ? 'resolution' : 'bill',
              number: b.identifier,
              session: b.session,
              title: b.title,
              sponsor: primary?.name ?? null,
              introduced: b.first_action_date ?? null,
              stage: stage(b),
              latest: { date: b.latest_action_date?.slice(0, 10) ?? null, text: b.latest_action_description ?? '' },
              url: official ?? b.openstates_url,
              source: b.openstates_url,
            });
            n++;
          }
        } catch (e) {
          console.warn(`${code} ${q} p${page}: ${e.message}`);
          break;
        }
        page++;
      } while (page <= max);
    }
    console.log(`${code}: ${n}`);
  }
  const list = [...items.values()].sort((a, b) => (b.latest.date ?? '').localeCompare(a.latest.date ?? ''));
  await mkdir(OUT, { recursive: true });
  await writeFile(
    join(OUT, 'states.json'),
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      since,
      method: `State bills with legislative action since ${since} matching: ${QUERIES.join(', ')}.`,
      sources: [{ label: 'Open States API (Plural Policy), compiled from official state legislature websites', url: 'https://docs.openstates.org/api-v3/' }],
      items: list,
    }, noEmDash),
  );
  console.log(`Wrote ${list.length} state items.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
