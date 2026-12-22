import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sitemapDates, lastmodFor } from '../../src/lib/sitemap-dates.mjs';

test('bill, research and campaign pages get dates; other pages do not', () => {
  const d = sitemapDates();
  const trace = lastmodFor(d, 'https://osaidefense.org/policy-tracker/us-119-hr-11301/');
  assert.match(trace, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(trace >= '2026-12-17');
  assert.match(lastmodFor(d, 'https://osaidefense.org/research/read-the-definitions/'), /^2026-/);
  assert.match(lastmodFor(d, 'https://osaidefense.org/campaigns/stop-the-trace-act/'), /^2026-/);
  assert.equal(lastmodFor(d, 'https://osaidefense.org/about/'), null);
  assert.equal(lastmodFor(d, 'https://osaidefense.org/policy-tracker/us-119-hr-11301'), trace);
});
