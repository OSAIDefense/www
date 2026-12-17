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
 * The free key allows 10 requests a minute and 250 a day, so this asks for
 * every state at once, oldest change first, and remembers where it stopped.
 * The next run picks up from there and only downloads what changed since.
 * The first full download can take more than one run.
 *
 * Env: OPENSTATES_API_KEY (required; free at https://open.pluralpolicy.com/accounts/profile/).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { noEmDash } from '../lib/text.mjs';
import { join } from 'node:path';

const KEY = process.env.OPENSTATES_API_KEY;
const OUT = join(process.cwd(), 'public', 'data', 'feed');
const FILE = join(OUT, 'states.json');
const FORMAT = 3; // raise this when toItem or stage changes, so every bill is downloaded again
const today = new Date().toISOString().slice(0, 10);
const since = new Date(Date.now() - 730 * 864e5).toISOString().slice(0, 10);
const TERMS = ['"artificial intelligence"', '"machine learning"', 'deepfake', '"automated decision"', '"algorithmic discrimination"', 'chatbot'];
const QUERY = TERMS.join(' OR ');
const PER_PAGE = 20; // the most the API allows
const PAUSE = 6500; // just under 10 requests a minute
const MAX_REQUESTS = 200; // leaves some of the daily 250 for a second run
const DEADLINE = Date.now() + 24 * 60e3; // the workflow stops this step at 30 minutes
const STATES = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware',
  DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa',
  KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota',
  MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey',
  NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon',
  PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah',
  VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
};
const CODES = Object.fromEntries(Object.entries(STATES).map(([code, name]) => [name, code]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clip = (text, max) => (text && text.length > max ? `${text.slice(0, max).trimEnd()}…` : (text ?? ''));

/** One page of results, or null once today's requests are used up. */
async function get(cursor, page) {
  const p = new URLSearchParams({ q: QUERY, action_since: since, sort: 'updated_asc', per_page: String(PER_PAGE), page: String(page) });
  if (cursor) p.set('updated_since', cursor);
  for (const part of ['sources', 'sponsorships', 'actions']) p.append('include', part);
  for (let t = 0; t < 5; t++) {
    const res = await fetch(`https://v3.openstates.org/bills?${p}`, { headers: { 'X-API-KEY': KEY } });
    if (res.ok) return res.json();
    const body = (await res.text()).slice(0, 300);
    if (res.status === 429 && /day/i.test(body)) return null;
    if (res.status !== 429 && res.status < 500) throw new Error(`${res.status} ${body}`);
    console.warn(`Try ${t + 1}: ${res.status} ${body}`);
    await sleep(20000 * (t + 1));
  }
  throw new Error('Open States kept refusing requests.');
}

// Laws Open States lists without saying so, in Hawaii and North Carolina's wording.
const SIGNED = /^(act \d+, |signed by gov|ch\. sl )/i;

/** Where a bill stands, from the action types Open States assigns. Actions don't always arrive in date order. */
function stage(b) {
  const actions = [...(b.actions ?? [])].sort((x, y) => (x.date ?? '').localeCompare(y.date ?? '') || (x.order ?? 0) - (y.order ?? 0));
  const has = (a, t) => (a.classification ?? []).includes(t);
  if (actions.some((a) => has(a, 'became-law') || has(a, 'executive-signature') || has(a, 'veto-override-passage') || SIGNED.test(a.description ?? ''))) return 'enacted';
  if (actions.some((a) => has(a, 'executive-veto'))) return 'vetoed';
  let result = 'introduced';
  const passed = new Set();
  for (const a of actions) {
    const types = a.classification ?? [];
    if (types.includes('failure') || types.includes('withdrawal')) result = 'failed';
    else if (types.includes('passage')) {
      passed.add(a.organization?.classification ?? a.organization?.name ?? 'legislature');
      result = passed.size > 1 ? 'passed-both' : 'passed-one';
    } else if (types.some((x) => x.startsWith('referral-committee') || x.startsWith('committee')) && result === 'introduced') result = 'in-committee';
  }
  return result;
}

function toItem(b, code) {
  const org = b.from_organization;
  const primary = (b.sponsorships ?? []).find((s) => s.primary) ?? b.sponsorships?.[0];
  const official = (b.sources ?? []).find((s) => /^https?:/.test(s.url) && !/openstates/.test(s.url))?.url;
  // Some states list a law's future effective date as an action. Show the last thing that has happened.
  const past = (b.actions ?? []).filter((a) => a.date && a.date.slice(0, 10) <= today).sort((x, y) => (x.order ?? 0) - (y.order ?? 0)).at(-1);
  const latest = b.latest_action_date?.slice(0, 10) > today && past ? past : { date: b.latest_action_date, description: b.latest_action_description };
  return {
    id: b.id,
    j: code,
    chamber: org?.classification === 'upper' ? 'Senate' : org?.classification === 'lower' ? 'House' : (org?.name ?? null),
    kind: (b.classification ?? []).some((c) => /resolution|memorial/.test(c)) ? 'resolution' : 'bill',
    number: b.identifier,
    session: b.session,
    title: clip(b.title, 400),
    sponsor: primary?.name ?? null,
    introduced: b.first_action_date?.slice(0, 10) || null,
    stage: stage(b),
    latest: { date: latest.date?.slice(0, 10) || null, text: clip(latest.description, 240) },
    url: official ?? b.openstates_url,
    source: b.openstates_url,
  };
}

async function save(items, cursor, complete) {
  // Bills with nothing new in two years drop off.
  const list = [...items.values()].filter((i) => (i.latest.date ?? '') >= since).sort((a, b) => b.latest.date.localeCompare(a.latest.date));
  await writeFile(
    FILE,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        since,
        query: QUERY,
        format: FORMAT,
        cursor,
        complete,
        method: `State bills with legislative action since ${since} whose text or title matches: ${TERMS.join(', ')}.`,
        sources: [{ label: 'Open States API (Plural Policy), compiled from official state legislature websites', url: 'https://docs.openstates.org/api-v3/' }],
        items: list,
      },
      noEmDash,
    ),
  );
  return list;
}

async function main() {
  await mkdir(OUT, { recursive: true });
  if (!KEY) {
    console.log('OPENSTATES_API_KEY not set: writing an empty state feed (the site shows a notice instead).');
    await writeFile(FILE, JSON.stringify({ pending: true, generatedAt: new Date().toISOString(), items: [] }));
    return;
  }

  const last = await readFile(FILE, 'utf8').then(JSON.parse).catch(() => null);
  const keep = last?.query === QUERY; // new search terms mean starting over
  const items = new Map(keep ? last.items.map((i) => [i.id, i]) : []);
  let cursor = keep && last.format === FORMAT ? last.cursor : '';
  let complete = keep ? last.complete : false;
  console.log(cursor ? `Continuing from ${cursor} with ${items.size} bills.` : `Starting a full download. ${items.size} saved bills stay up meanwhile.`);

  let page = 1;
  let requests = 0;
  while (requests < MAX_REQUESTS && Date.now() < DEADLINE) {
    const d = await get(cursor, page);
    requests++;
    if (!d) {
      console.log("Today's requests are used up.");
      break;
    }
    const found = d.results ?? [];
    for (const b of found) {
      const code = CODES[b.jurisdiction?.name]; // skips Congress, which has its own feed
      if (code) items.set(b.id, toItem(b, code));
    }
    if (requests === 1 || requests % 20 === 0) console.log(`Request ${requests}: ${d.pagination.total_items} left, ${items.size} state bills so far.`);

    // Continue from the last change seen, so bills updated meanwhile can't shift the pages.
    const next = found.at(-1)?.updated_at?.replace(/(Z|[+-]\d\d:?\d\d)$/, '');
    const done = d.pagination.page >= d.pagination.max_page;
    if (next && next !== cursor) {
      cursor = next;
      page = 1;
    } else page++;
    if (done) complete = true;
    await save(items, cursor, complete);
    if (done) break;
    await sleep(PAUSE);
  }
  const list = [...items.values()];
  console.log(`${complete ? 'Complete' : 'Not complete yet'}: ${list.length} state items from ${new Set(list.map((i) => i.j)).size} states, ${requests} requests.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
