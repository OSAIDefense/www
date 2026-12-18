import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeStateFeed, isBill, AI_TITLE, billKey } from '../../src/lib/feed-bills.mjs';

const NOW = Date.parse('2026-12-18T12:00:00Z');
const item = (o) => ({ id: o.number, kind: 'bill', chamber: 'House', session: '2026', sponsor: null, introduced: null, source: 'https://openstates.org/x', url: 'https://leg.example.gov/b', latest: { date: '2026-03-01', text: 'x' }, stage: 'in-committee', title: 'A bill', ...o });
const feed = (items, extra = {}) => ({ generatedAt: '2026-12-18T02:00:00Z', since: '2024-12-18', complete: true, items, ...extra });

test('missing, pending, incomplete or stale feeds give null', () => {
  assert.equal(summarizeStateFeed(null, NOW), null);
  assert.equal(summarizeStateFeed({ pending: true }, NOW), null);
  assert.equal(summarizeStateFeed(feed([], { complete: false }), NOW), null);
  assert.equal(summarizeStateFeed(feed([], { generatedAt: '2026-12-01T00:00:00Z' }), NOW), null);
  assert.equal(summarizeStateFeed(feed([], { generatedAt: 'nonsense' }), NOW), null);
  assert.notEqual(summarizeStateFeed(feed([]), NOW), null);
});

test('bills only: resolutions and Montana drafts are left out', () => {
  assert.equal(isBill({ kind: 'bill', number: 'HB 12' }), true);
  assert.equal(isBill({ kind: 'resolution', number: 'HCR 53' }), false);
  assert.equal(isBill({ kind: 'bill', number: 'LC 4372' }), false);
  assert.equal(isBill({ kind: 'bill', number: 'HD 5719' }), false);
  assert.equal(billKey('SB26-189'), billKey('SB 189'));
  assert.equal(billKey('H.B. 149'), 'HB149');
  assert.equal(billKey('S6953B'), billKey('S 6953'));
  const s = summarizeStateFeed(
    feed([item({ j: 'MT', number: 'HB 1' }), item({ j: 'MT', number: 'LC 4372' }), item({ j: 'MT', number: 'HJ 2', kind: 'resolution' })]),
    NOW,
  );
  assert.equal(s.states.MT.bills, 1);
});

test('AI laws count only enacted bills whose title is about AI', () => {
  const s = summarizeStateFeed(
    feed([
      item({ j: 'OH', number: 'HB 96', stage: 'enacted', title: 'Make operating appropriations' }),
      item({ j: 'OH', number: 'HB 1', stage: 'enacted', title: 'Regulate deepfake political ads' }),
      item({ j: 'OH', number: 'SB 2', stage: 'in-committee', title: 'Artificial intelligence in schools' }),
    ]),
    NOW,
  );
  assert.equal(s.states.OH.bills, 3);
  assert.equal(s.states.OH.aiLaws, 1);
  assert.deepEqual(s.states.OH.laws.map((l) => l.number), ['HB 1']);
  assert.ok(AI_TITLE.test('Relates to requiring advertisements to disclose the use of a synthetic performer'));
  assert.ok(!AI_TITLE.test('RELATING TO HEALTH.'));
  // Pinned from the live feed: intimate-image laws that don't mention AI stay out; AI-generated imagery counts.
  assert.ok(!AI_TITLE.test('Uniform Civil Remedies for Unauthorized Disclosure of Intimate Images Act'));
  assert.ok(AI_TITLE.test('computer-generated pictorial representations; unlawful disclosure'));
  assert.ok(!AI_TITLE.test('Synthetic drugs; scheduling'));
  assert.ok(!AI_TITLE.test('Algorithmic rent pricing'));
});

test('recent bills: newest action first, at most 8; bad items and links are skipped', () => {
  const many = Array.from({ length: 12 }, (_, n) => item({ j: 'CA', number: `AB ${n + 1}`, latest: { date: `2026-0${(n % 9) + 1}-10`, text: '' } }));
  many.push(item({ j: 'CA', number: 'AB 99', latest: { date: null, text: '' }, url: 'javascript:alert(1)', source: 'also bad' }));
  many.push(item({ j: 'XX1', number: 'AB 100' }), null);
  const s = summarizeStateFeed(feed(many), NOW);
  assert.equal(s.states.CA.bills, 13);
  assert.equal(s.states.CA.recent.length, 8);
  assert.equal(s.states.CA.recent[0].date, '2026-09-10');
  const undated = summarizeStateFeed(feed([many[12]]), NOW).states.CA.recent[0];
  assert.equal(undated.url, null);
});

test('titles: em dashes become commas and long titles are clipped', () => {
  const s = summarizeStateFeed(feed([item({ j: 'NY', number: 'S 1', title: `AI \u2014 rules ${'x'.repeat(400)}` })]), NOW);
  const t = s.states.NY.recent[0].title;
  assert.ok(!t.includes('\u2014'));
  assert.ok(t.length <= 221);
});
