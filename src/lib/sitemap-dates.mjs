// Last-changed dates for the sitemap. Only pages with a date we can stand behind get one:
// bill pages (from the record and any campaign that links to it), research and campaign
// pages (from their front matter), and the pages built from the legislative feeds (the
// newest action date in the data, not the time the feed was refreshed). Other pages are
// left without a date rather than given a guess, because search engines ignore lastmod
// on sites where it isn't reliable. Dates after today are dropped.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export function sitemapDates(root = process.cwd(), today = new Date().toISOString().slice(0, 10)) {
  const day = (s) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s) && s.slice(0, 10) <= today ? s.slice(0, 10) : null);
  const latest = (...ds) => ds.filter(Boolean).sort().at(-1) ?? null;
  const front = (text, key) => day((text.match(new RegExp(`^${key}:\\s*['"]?([0-9-]{10})`, 'm')) ?? [])[1]);
  const json = (...p) => {
    try {
      return JSON.parse(readFileSync(join(root, ...p), 'utf8'));
    } catch {
      return null;
    }
  };
  const files = (dir, ext) => {
    try {
      return readdirSync(join(root, 'src', 'content', dir)).filter((f) => f.endsWith(ext) && !f.startsWith('_'));
    } catch {
      return [];
    }
  };
  const dates = new Map();
  const bump = (path, when) => when && dates.set(path, latest(dates.get(path), when));

  // Research and campaigns; a campaign's date also counts for the bill pages that show it.
  const campaignFor = new Map();
  for (const [dir, path] of [['research', '/research/'], ['campaigns', '/campaigns/']]) {
    for (const f of files(dir, '.md')) {
      const text = readFileSync(join(root, 'src', 'content', dir, f), 'utf8');
      const when = latest(front(text, 'published'), front(text, 'updated'));
      bump(`${path}${f.slice(0, -3)}/`, when);
      if (dir === 'campaigns' && when) {
        const block = (text.match(/^relatedLegislation:\s*\n((?:\s+-\s*.+\n)+)/m) ?? [])[1] ?? '';
        for (const id of block.match(/[a-z0-9-]+(?=\s*$)/gm) ?? []) campaignFor.set(id, latest(campaignFor.get(id), when));
      }
    }
  }

  // Bill pages.
  for (const f of files('legislation', '.json')) {
    const d = json('src', 'content', 'legislation', f);
    if (!d) continue;
    const id = f.slice(0, -5);
    bump(`/policy-tracker/${id}/`, latest(day(d.verifiedAt), day(d.latestAction?.date), day(d.analysis?.review?.reviewedAt), campaignFor.get(id)));
  }

  // Pages built from the feeds: the newest action in the data.
  const newest = (items) => latest(...items.map((i) => day(i?.latest?.date)));
  const fed = json('public', 'data', 'feed', 'federal.json');
  const fedWhen = fed && !fed.pending && Array.isArray(fed.items) ? newest(fed.items) : null;
  for (const p of ['/policy-tracker/federal/', '/policy-tracker/federal/house/', '/policy-tracker/federal/senate/', '/policy-tracker/federal/executive/']) bump(p, fedWhen);
  const st = json('public', 'data', 'feed', 'states.json');
  if (st && st.complete === true && Array.isArray(st.items)) {
    const byState = new Map();
    for (const i of st.items) if (i && /^[A-Z]{2}$/.test(i.j ?? '')) (byState.get(i.j) ?? byState.set(i.j, []).get(i.j)).push(i);
    for (const [j, items] of byState) bump(`/policy-tracker/state/${j.toLowerCase()}/`, newest(items));
    const stWhen = newest(st.items);
    bump('/policy-tracker/state/', stWhen);
    bump('/policy-tracker/all-legislation/', latest(stWhen, fedWhen));
  }
  return dates;
}

/** lastmod for one sitemap URL, or null. */
export function lastmodFor(dates, url) {
  return dates.get(new URL(url).pathname.replace(/\/?$/, '/')) ?? null;
}
