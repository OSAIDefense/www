// Plain module (no Astro imports) so node --test and the browser can both use it.
// Shared by the state map, the state pages and the All legislation browser.

/** Stage labels for feed items, in order of progress. */
export const STAGE = {
  introduced: { label: 'Introduced', tone: 'blue', order: 1 },
  'in-committee': { label: 'In committee', tone: 'blue', order: 2 },
  reported: { label: 'Reported from committee', tone: 'blue', order: 3 },
  'passed-one': { label: 'Passed one chamber', tone: 'blue', order: 4 },
  'passed-both': { label: 'Passed both chambers', tone: 'blue', order: 5 },
  enacted: { label: 'Became law', tone: 'law', order: 6 },
  vetoed: { label: 'Vetoed', tone: 'dead', order: 0 },
  failed: { label: 'Did not pass', tone: 'dead', order: 0 },
  unknown: { label: 'Status unknown', tone: 'blue', order: 0 },
};

/** A bill: not a resolution, a Montana bill draft request ("LC 1234") or a Massachusetts docket number ("HD 5719"). */
export function isBill(i) {
  return i.kind === 'bill' && !/^(LC|HD|SD)\s?\d/.test(i.number ?? '');
}

/** "SB 189", "SB26-189", "S.B. 189" and "SB 189B" (amended print) all become "SB189", to match our reviewed records to feed rows. */
export function billKey(number) {
  return String(number ?? '')
    .toUpperCase()
    .replace(/[\s.]/g, '')
    .replace(/^([A-Z]+)\d{2}-(?=\d)/, '$1')
    .replace(/^([A-Z]+\d+)[A-Z]$/, '$1');
}

/**
 * The feed matches bills whose text mentions AI, which also catches budgets
 * and other bills that only mention it in passing. The map's "became law"
 * count uses only bills whose title is about AI, so a reader can check it.
 */
export const AI_TITLE =
  /artificial intelligence|\bA\.?I\.?\b|machine learning|deep ?fakes?|synthetic (media|content|images?|depictions?|performers?|voices?)|chatbots?|algorithmic discrimination|automated decision|digital replicas?|generative|intimate digital|computer[- ]generated|artificial(ly)? (generated|intimate|sexual)|fabricated depictions?|digitally (altered|created|fabricated)|large language/i;

const CODES = /^[A-Z]{2}$/;
const http = (u) => (typeof u === 'string' && /^https?:\/\//.test(u) ? u : null);
const clip = (t, n) => (t.length > n ? `${t.slice(0, n).trimEnd()}…` : t);
const tidy = (t) => clip(String(t ?? '').replace(/\s*\u2014\s*/g, ', ').replace(/\s+/g, ' ').trim(), 220);

/**
 * Per-state summary of the state feed, or null when the feed is missing,
 * still loading, incomplete, or more than `maxAgeDays` old.
 * @param {any} feed parsed public/data/feed/states.json
 * @param {number} now ms since epoch
 */
export function summarizeStateFeed(feed, now = Date.now(), maxAgeDays = 7) {
  if (!feed || feed.pending || feed.complete !== true || !Array.isArray(feed.items)) return null;
  const age = now - Date.parse(feed.generatedAt);
  if (!(age >= -864e5 && age <= maxAgeDays * 864e5)) return null;
  /** @type {Record<string, { bills: number, aiLaws: number, laws: any[], recent: any[] }>} */
  const states = {};
  const all = {};
  for (const i of feed.items) {
    if (!i || !CODES.test(i.j ?? '') || !isBill(i)) continue;
    const row = {
      number: String(i.number),
      title: tidy(i.title),
      ai: AI_TITLE.test(String(i.title ?? '')),
      stage: STAGE[i.stage] ? i.stage : 'unknown',
      date: typeof i.latest?.date === 'string' ? i.latest.date : null,
      url: http(i.url) ?? http(i.source),
    };
    (all[i.j] ??= []).push(row);
  }
  const byDate = (a, b) => (b.date ?? '').localeCompare(a.date ?? '') || a.number.localeCompare(b.number, 'en', { numeric: true });
  for (const [st, rows] of Object.entries(all)) {
    rows.sort(byDate);
    const laws = rows.filter((r) => r.stage === 'enacted' && r.ai);
    states[st] = { bills: rows.length, aiLaws: laws.length, laws: laws.slice(0, 10), recent: rows.slice(0, 8) };
  }
  return { states, since: String(feed.since ?? ''), generatedAt: String(feed.generatedAt) };
}
