#!/usr/bin/env node
/**
 * Federal comment periods on AI, from the Federal Register.
 *
 *   Source: Federal Register API (https://www.federalregister.gov/developers/documentation/api/v1),
 *   proposed rules, rules and notices whose comment period is open or closed
 *   in the last 90 days, found by AI search terms and then kept only if the
 *   title or summary is about AI (full-text search alone matches documents
 *   that mention AI in passing).
 *
 *   src/data/comment-periods.json lets the team hide a document or add one
 *   the filter missed, by Federal Register document number.
 *
 * Writes public/data/comments.json. No key needed.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { noEmDash } from '../lib/text.mjs';

const API = 'https://www.federalregister.gov/api/v1';
const OUT = join(process.cwd(), 'public', 'data');
const UA = { 'user-agent': 'osaidefense-site-build (+https://osaidefense.org)' };
const TERMS = '"artificial intelligence" | "machine learning" | deepfake | "large language model" | "generative AI" | "foundation model" | "open-weight"';
const ABOUT_AI =
  /artificial intelligence|\bAI\b|machine learning|deep ?fakes?|large language models?|generative|foundation models?|frontier models?|open[- ]weights?|neural networks?|automated decision|algorithmic|synthetic media|chatbots?/i;
const ROUTINE = /^Agency Information Collection Activities|Sunshine Act|^Meeting of|Charter Renewal/i;
const FIELDS = [
  'document_number',
  'title',
  'type',
  'action',
  'abstract',
  'agencies',
  'publication_date',
  'comments_close_on',
  'html_url',
  'comment_url',
  'regulations_dot_gov_info',
];
const TYPE = { 'Proposed Rule': 'Proposed rule', Rule: 'Rule open for comment', Notice: 'Notice or request for information' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, tries = 4) {
  for (let t = 1; ; t++) {
    try {
      const res = await fetch(url, { headers: UA });
      if (res.ok) return res.json();
      if (t >= tries || (res.status !== 429 && res.status < 500)) throw new Error(`${url} → HTTP ${res.status}`);
    } catch (err) {
      if (t >= tries) throw err;
    }
    await sleep(2000 * t);
  }
}

const day = (d) => d.toISOString().slice(0, 10);
const clip = (s, n) => (s && s.length > n ? `${s.slice(0, n).replace(/\s+\S*$/, '')}…` : s ?? '');

function shape(r) {
  const docket = r.regulations_dot_gov_info?.docket_id ?? null;
  return {
    id: r.document_number,
    title: r.title,
    type: TYPE[r.type] ?? r.type,
    agencies: [...new Set((r.agencies ?? []).map((a) => a.name ?? a.raw_name).filter(Boolean))],
    published: r.publication_date,
    closes: r.comments_close_on,
    summary: clip(r.abstract, 700),
    url: r.html_url,
    // Regulations.gov takes comments for most rules. Others say how to comment in the document's ADDRESSES section.
    commentUrl: r.comment_url || null,
    docket,
  };
}

async function main() {
  const overrides = JSON.parse(await readFile(join(process.cwd(), 'src', 'data', 'comment-periods.json'), 'utf8'));
  const hide = new Set(overrides.hide ?? []);
  const since = new Date(Date.now() - 90 * 86400000);
  const found = new Map();

  for (let page = 1; page <= 10; page++) {
    const q = new URLSearchParams([
      ['per_page', '100'],
      ['page', String(page)],
      ['order', 'newest'],
      ['conditions[term]', TERMS],
      ['conditions[comment_date][gte]', day(since)],
      ...['PRORULE', 'RULE', 'NOTICE'].map((t) => ['conditions[type][]', t]),
      ...FIELDS.map((f) => ['fields[]', f]),
    ]);
    const data = await get(`${API}/documents.json?${q}`);
    for (const r of data.results ?? []) {
      if (!r.comments_close_on || ROUTINE.test(r.title) || !ABOUT_AI.test(`${r.title} ${r.abstract ?? ''}`)) continue;
      found.set(r.document_number, r);
    }
    if (!data.next_page_url) break;
    await sleep(500);
  }
  for (const id of overrides.add ?? []) {
    if (found.has(id)) continue;
    const r = await get(`${API}/documents/${encodeURIComponent(id)}.json?${new URLSearchParams(FIELDS.map((f) => ['fields[]', f]))}`);
    if (r.comments_close_on) found.set(id, r);
  }

  const today = day(new Date());
  const items = [...found.values()].filter((r) => !hide.has(r.document_number)).map(shape);
  const open = items.filter((i) => i.closes >= today).sort((a, b) => a.closes.localeCompare(b.closes));
  const closed = items.filter((i) => i.closes < today).sort((a, b) => b.closes.localeCompare(a.closes));

  await mkdir(OUT, { recursive: true });
  await writeFile(
    join(OUT, 'comments.json'),
    JSON.stringify({ fetchedAt: new Date().toISOString(), source: 'https://www.federalregister.gov/', open, closed }, noEmDash),
  );
  console.log(`Wrote ${open.length} open and ${closed.length} recently closed comment periods.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
