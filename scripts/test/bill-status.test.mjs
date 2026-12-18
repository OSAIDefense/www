import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { openModelEffects, namesBill, statusLine } from '../../src/lib/bill-status.mjs';

const LEG = new URL('../../src/content/legislation/', import.meta.url).pathname;
const records = readdirSync(LEG)
  .filter((f) => f.endsWith('.json'))
  .map((f) => ({ id: f.replace(/\.json$/, ''), data: JSON.parse(readFileSync(join(LEG, f), 'utf8')) }));

const group = (s) => (s === 'enacted' || s === 'signed-order' ? 'passed' : s === 'vetoed' || s === 'failed' ? 'defeated' : 'active');
const text = (line) => (line ? `${line.before}${line.link ? line.link.title : ''}${line.after ?? ''}` : null);

test('openModelEffects: a text point needs a cite, a reading point does not', () => {
  const base = { basedOn: 'The bill as introduced.', verifiedAt: '2026-12-17' };
  const ok = (points) => openModelEffects.safeParse({ ...base, groups: [{ who: 'developers', points }] }).success;
  assert.equal(ok([{ basis: 'text', text: 'A duty.', cite: 'Sec. 2' }]), true);
  assert.equal(ok([{ basis: 'text', text: 'A duty.' }]), false);
  assert.equal(ok([{ basis: 'reading', text: 'It could chill releases.' }]), true);
  assert.equal(ok([{ basis: 'guess', text: 'x' }]), false);
  assert.equal(ok([]), false);
  // Protections and limits from the text must cite their section; readings need not.
  const g = [{ who: 'developers', points: [{ basis: 'reading', text: 'x' }] }];
  assert.equal(openModelEffects.safeParse({ ...base, groups: g, protects: [{ text: 'No ban.' }] }).success, false);
  assert.equal(openModelEffects.safeParse({ ...base, groups: g, protects: [{ text: 'No ban.', cite: 'Sec. 4' }] }).success, true);
  assert.equal(openModelEffects.safeParse({ ...base, groups: g, limits: [{ text: 'Unclear.', basis: 'reading' }] }).success, true);
  // No harms at all is allowed only with a note saying so.
  assert.equal(openModelEffects.safeParse({ ...base, groups: [] }).success, false);
  assert.equal(openModelEffects.safeParse({ ...base, groups: [], notTouched: 'We found nothing in this text that burdens open models.' }).success, true);
  assert.equal(openModelEffects.safeParse({ ...base, groups: [{ who: 'developers', points: [{ basis: 'reading', text: 'x' }] }], typo: 1 }).success, false);
});

test('every record with openModelEffects parses', () => {
  for (const r of records) {
    if (!r.data.openModelEffects) continue;
    const res = openModelEffects.safeParse(r.data.openModelEffects);
    assert.ok(res.success, `${r.id}: ${res.error?.message}`);
  }
});

test('supersededBy points at a record that exists', () => {
  const ids = new Set(records.map((r) => r.id));
  for (const r of records) if (r.data.supersededBy) assert.ok(ids.has(r.data.supersededBy.id), r.id);
});

test('status line: each branch', () => {
  const c = { title: 'Tell Congress', href: '/campaigns/x/' };
  assert.equal(statusLine({ type: 'bill', group: 'active', status: 'in-committee', analysisShown: true }), null);
  assert.equal(text(statusLine({ type: 'bill', group: 'active', status: 'in-committee', analysisShown: false, campaign: { ...c, approved: true } })), 'Our campaign on this bill: Tell Congress.');
  assert.match(text(statusLine({ type: 'bill', group: 'active', status: 'in-committee', analysisShown: false, campaign: { ...c, approved: false } })), /^Our position: still under review\. .*in draft: Tell Congress\.$/);
  // A campaign only speaks for a bill that can still change.
  assert.equal(text(statusLine({ type: 'bill', group: 'passed', status: 'enacted', analysisShown: false, campaign: { ...c, approved: true } })), "Our position: still under review. We're tracking this law.");
  assert.equal(text(statusLine({ type: 'bill', group: 'defeated', status: 'vetoed', analysisShown: false })), 'This bill was vetoed. We keep it here for reference.');
  assert.equal(text(statusLine({ type: 'bill', group: 'defeated', status: 'failed', analysisShown: false })), 'This bill did not pass. We keep it here for reference.');
  assert.equal(
    text(statusLine({ type: 'bill', group: 'passed', status: 'enacted', analysisShown: false, supersededBy: { title: 'SB26-189', href: '/x/', relation: 'repealed-and-reenacted' } })),
    'This law was repealed and reenacted by SB26-189. We keep it here for reference.',
  );
  assert.equal(
    text(statusLine({ type: 'bill', group: 'passed', status: 'enacted', analysisShown: false, supersededBy: { title: 'S8828', href: '/x/', relation: 'amended' } })),
    'This law was amended by S8828. We keep it here for reference.',
  );
  assert.equal(text(statusLine({ type: 'executive-order', group: 'passed', status: 'signed-order', analysisShown: false })), "Our position: still under review. We're tracking this order.");
  assert.equal(text(statusLine({ type: 'bill', group: 'active', status: 'introduced', analysisShown: false })), "Our position: still under review. We're tracking this bill.");
});

test('status line for every record (campaigns aside)', () => {
  for (const r of records) {
    const d = r.data;
    const line = text(
      statusLine({
        type: d.type,
        group: group(d.status),
        status: d.status,
        analysisShown: !!d.analysis,
        supersededBy: d.supersededBy ? { title: d.supersededBy.id, href: '#', relation: d.supersededBy.relation } : null,
      }),
    );
    if (d.analysis) assert.equal(line, null, r.id);
    else if (d.status === 'vetoed') assert.match(line, /vetoed/, r.id);
    else if (d.supersededBy) assert.match(line, /^This law was (amended|repealed and reenacted) by /, r.id);
    else assert.match(line, /^Our position: still under review\. We're tracking this (bill|law|order|rule)\.$/, r.id);
  }
});

test('namesBill: own number only', () => {
  const trace = { number: 'H.R. 11301', title: 'TRACE Act' };
  assert.equal(namesBill('Oppose H.R. 11301 as written.', trace), true);
  assert.equal(namesBill('Oppose H.R. 11301 and H.R. 10152.', trace), false);
  assert.equal(namesBill('Oppose H.R. 113011.', trace), false);
  assert.equal(namesBill('About the Frontier Model Visibility Act.', { number: 'Pending', title: 'Frontier Model Visibility Act' }), true);
});

test('no em dashes in legislation records or campaigns (parsed strings too)', () => {
  const walk = (v, where) => {
    if (typeof v === 'string') assert.ok(!/\u2014/.test(v), `dash in ${where}: ${v.slice(0, 80)}`);
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${where}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${where}.${k}`);
  };
  for (const r of records) walk(r.data, r.id);
  const CAMP = new URL('../../src/content/campaigns/', import.meta.url).pathname;
  for (const f of readdirSync(CAMP)) assert.ok(!/\u2014/.test(readFileSync(join(CAMP, f), 'utf8')), f);
});
