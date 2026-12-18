/**
 * The state legislative feed, read once at build time.
 *
 * public/data/feed/states.json is downloaded by the data refresh and restored
 * from cache before each deploy. When it is missing, still loading, incomplete
 * or stale, this returns null and pages fall back to our reviewed records.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { summarizeStateFeed, type StateFeedSummary } from './feed-bills.mjs';

let cached: Promise<StateFeedSummary | null> | undefined;

export function loadStateFeed(): Promise<StateFeedSummary | null> {
  cached ??= readFile(join(process.cwd(), 'public', 'data', 'feed', 'states.json'), 'utf8')
    .then((text) => {
      const feed = JSON.parse(text);
      const summary = summarizeStateFeed(feed);
      if (!summary) console.warn(`State feed not used (pending, incomplete or older than 7 days; generated ${feed?.generatedAt ?? 'unknown'}). The map shows reviewed states only.`);
      return summary;
    })
    .catch((e) => {
      console.warn(`State feed not available (${e instanceof Error ? e.message : e}). The map shows reviewed states only.`);
      return null;
    });
  return cached;
}

/** A date like "December 18, 2026", fixed to Eastern time so the page reads the same everywhere. */
export function feedDate(iso: string) {
  const t = Date.parse(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  return Number.isNaN(t) ? '' : new Date(t).toLocaleDateString('en-US', { timeZone: 'America/New_York', year: 'numeric', month: 'long', day: 'numeric' });
}
