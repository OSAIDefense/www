import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sitemapDates, lastmodFor } from '../../src/lib/sitemap-dates.mjs';

const U = (p) => `https://osaidefense.org${p}`;
function site(stateFeed) {
  const root = mkdtempSync(join(tmpdir(), 'smd-'));
  const w = (p, s) => {
    mkdirSync(join(root, p, '..'), { recursive: true });
    writeFileSync(join(root, p), typeof s === 'string' ? s : JSON.stringify(s));
  };
  w('src/content/legislation/us-1-hr-1.json', { verifiedAt: '2026-12-01', latestAction: { date: '2026-12-09' }, analysis: { review: { reviewedAt: '2026-12-10' } } });
  w('src/content/legislation/us-1-hr-2.json', { verifiedAt: '2099-01-01', latestAction: { date: '2026-11-01' } });
  w('src/content/legislation/broken.json', '{');
  w('src/content/campaigns/stop-it.md', "---\ntitle: x\nrelatedLegislation:\n  - us-1-hr-1\nupdated: 2026-12-15\n---\n");
  w('src/content/research/_draft.md', '---\npublished: 2026-12-01\n---\n');
  w('src/content/research/note.md', "---\npublished: '2026-12-02'\n---\n");
  w('public/data/feed/federal.json', { items: [{ latest: { date: '2026-12-11' } }] });
  if (stateFeed) w('public/data/feed/states.json', stateFeed);
  return sitemapDates(root, '2026-12-20');
}

test('bills take the latest of record and linked campaign dates; future dates are dropped', () => {
  const d = site(null);
  assert.equal(lastmodFor(d, U('/policy-tracker/us-1-hr-1/')), '2026-12-15');
  assert.equal(lastmodFor(d, U('/policy-tracker/us-1-hr-1')), '2026-12-15');
  assert.equal(lastmodFor(d, U('/policy-tracker/us-1-hr-2/')), '2026-11-01');
  assert.equal(lastmodFor(d, U('/campaigns/stop-it/')), '2026-12-15');
  assert.equal(lastmodFor(d, U('/research/note/')), '2026-12-02');
  assert.equal(lastmodFor(d, U('/research/_draft/')), null);
  assert.equal(lastmodFor(d, U('/about/')), null);
  assert.equal(lastmodFor(d, U('/policy-tracker/federal/senate/')), '2026-12-11');
});

test('state pages use the newest action in the feed, not the refresh time', () => {
  const items = [
    { j: 'CA', latest: { date: '2026-12-05' } },
    { j: 'CA', latest: { date: '2026-10-01' } },
    { j: 'TX', latest: { date: '2026-06-01' } },
  ];
  const d = site({ generatedAt: '2026-12-20T06:00:00Z', complete: true, items });
  assert.equal(lastmodFor(d, U('/policy-tracker/state/ca/')), '2026-12-05');
  assert.equal(lastmodFor(d, U('/policy-tracker/state/tx/')), '2026-06-01');
  assert.equal(lastmodFor(d, U('/policy-tracker/state/dc/')), null);
  assert.equal(lastmodFor(d, U('/policy-tracker/state/')), '2026-12-05');
  assert.equal(lastmodFor(d, U('/policy-tracker/all-legislation/')), '2026-12-11');
  for (const bad of [{ pending: true }, { complete: false, items }, '{']) {
    assert.equal(lastmodFor(site(bad), U('/policy-tracker/state/ca/')), null);
  }
});
