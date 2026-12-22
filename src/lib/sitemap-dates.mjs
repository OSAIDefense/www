// Last-changed dates for the sitemap. Only pages with a date we can stand behind get one:
// bill pages (from the record), research and campaign pages (from their front matter),
// and the pages built from the legislative feed (from the feed's build time). Other
// pages are left without a date rather than given a guess, because search engines
// ignore lastmod on sites where it isn't reliable.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const day = (s) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);
const latest = (...ds) => ds.filter(Boolean).sort().at(-1) ?? null;
const front = (text, key) => day((text.match(new RegExp(`^${key}:\\s*['"]?([0-9-]{10})`, 'm')) ?? [])[1]);

export function sitemapDates(root = process.cwd()) {
  const dates = new Map();
  const content = join(root, 'src', 'content');
  const files = (dir, ext) => {
    try {
      return readdirSync(join(content, dir)).filter((f) => f.endsWith(ext) && !f.startsWith('_'));
    } catch {
      return [];
    }
  };

  const fed = [];
  for (const f of files('legislation', '.json')) {
    try {
      const d = JSON.parse(readFileSync(join(content, 'legislation', f), 'utf8'));
      const id = f.slice(0, -5);
      const when = latest(day(d.verifiedAt), day(d.latestAction?.date), day(d.analysis?.review?.reviewedAt));
      if (when) dates.set(`/policy-tracker/${id}/`, when);
      if (when && id.startsWith('us-')) fed.push(when);
    } catch {}
  }
  const fedLatest = latest(...fed);
  if (fedLatest) dates.set('/policy-tracker/federal/', fedLatest);

  for (const [dir, path] of [['research', '/research/'], ['campaigns', '/campaigns/']]) {
    for (const f of files(dir, '.md')) {
      const text = readFileSync(join(content, dir, f), 'utf8');
      const when = latest(front(text, 'published'), front(text, 'updated'));
      if (when) dates.set(`${path}${f.slice(0, -3)}/`, when);
    }
  }

  try {
    const feed = JSON.parse(readFileSync(join(root, 'public', 'data', 'feed', 'states.json'), 'utf8'));
    const when = feed.complete === true ? day(feed.generatedAt) : null;
    if (when) {
      dates.set('/policy-tracker/all-legislation/', when);
      dates.set('/policy-tracker/state/', when);
      dates.set('STATE_PAGES', when);
    }
  } catch {}
  return dates;
}

/** lastmod for one sitemap URL, or null. */
export function lastmodFor(dates, url) {
  const path = new URL(url).pathname.replace(/\/?$/, '/');
  if (dates.has(path)) return dates.get(path);
  if (/^\/policy-tracker\/state\/[a-z]{2}\/$/.test(path)) return dates.get('STATE_PAGES') ?? null;
  return null;
}
