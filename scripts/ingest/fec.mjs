#!/usr/bin/env node
/**
 * AI-related political money, from the Federal Election Commission.
 *
 *   Source: OpenFEC API (https://api.open.fec.gov/), committee totals and
 *   independent expenditures (Schedule E) by candidate.
 *
 * Committees come from data/fec-committees.json (editorially curated) plus
 * any committee whose official FEC name contains "artificial intelligence".
 * Writes public/data/influence/fec.json. Facts only, as reported to the FEC.
 *
 * Env: FEC_API_KEY (an api.data.gov key; DEMO_KEY is heavily rate limited).
 */
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { noEmDash } from '../lib/text.mjs';
import { join } from 'node:path';

const KEY = process.env.FEC_API_KEY || 'DEMO_KEY';
const API = 'https://api.open.fec.gov/v1';
const OUT = join(process.cwd(), 'public', 'data', 'influence');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(path, params = {}) {
  const url = `${API}${path}?${new URLSearchParams({ api_key: KEY, ...params })}`;
  for (let t = 0; t < 3; t++) {
    const res = await fetch(url);
    if (res.status === 429) {
      await sleep(20000 * (t + 1));
      continue;
    }
    if (!res.ok) throw new Error(`${path} → ${res.status}`);
    await sleep(KEY === 'DEMO_KEY' ? 1500 : 250);
    return res.json();
  }
  throw new Error(`${path} → rate limited`);
}

async function main() {
  const cfg = JSON.parse(await readFile(join(process.cwd(), 'data', 'fec-committees.json'), 'utf8'));
  const cycle = String(cfg.cycle);
  const ids = new Map(cfg.committees.map((c) => [c.id, { why: c.why, source: 'curated' }]));

  const found = await get('/committees/', { q: 'artificial intelligence', per_page: '50', cycle });
  for (const c of found.results ?? []) {
    if (/artificial intelligence/i.test(c.name) && !ids.has(c.committee_id)) ids.set(c.committee_id, { why: 'Official FEC committee name refers to artificial intelligence.', source: 'name-match' });
  }

  const committees = [];
  for (const [id, meta] of ids) {
    try {
      const info = (await get(`/committee/${id}/`)).results?.[0];
      const totals = (await get(`/committee/${id}/totals/`, { cycle })).results?.[0] ?? {};
      let ie = { results: [] };
      try {
        ie = await get('/schedules/schedule_e/by_candidate/', { committee_id: id, cycle, per_page: '100' });
      } catch (e) {
        console.warn(`  no independent-expenditure breakdown for ${id}: ${e.message}`);
      }
      const byCand = new Map();
      for (const r of ie.results ?? []) {
        const k = r.candidate_id;
        const cur = byCand.get(k) ?? { candidate: r.candidate_name, id: k, support: 0, oppose: 0 };
        if (r.support_oppose_indicator === 'S') cur.support += r.total;
        else cur.oppose += r.total;
        byCand.set(k, cur);
      }
      committees.push({
        id,
        name: info?.name ?? id,
        type: info?.committee_type_full ?? null,
        designation: info?.designation_full ?? null,
        treasurer: info?.treasurer_name ?? null,
        firstFiled: info?.first_file_date ?? null,
        why: meta.why,
        inclusion: meta.source,
        receipts: totals.receipts ?? null,
        disbursements: totals.disbursements ?? null,
        independentExpenditures: totals.independent_expenditures ?? null,
        cashOnHand: totals.last_cash_on_hand_end_period ?? null,
        coverageEnd: totals.coverage_end_date ?? null,
        topTargets: [...byCand.values()].sort((a, b) => b.support + b.oppose - (a.support + a.oppose)).slice(0, 10),
        url: `https://www.fec.gov/data/committee/${id}/?cycle=${cycle}`,
      });
      console.log(`${id} ${info?.name}`);
    } catch (e) {
      console.warn(`skip ${id}: ${e.message}`);
    }
  }
  committees.sort((a, b) => (b.receipts ?? 0) - (a.receipts ?? 0));
  await mkdir(OUT, { recursive: true });
  await writeFile(
    join(OUT, 'fec.json'),
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      cycle,
      committees,
      sources: [{ label: 'Federal Election Commission, OpenFEC API', url: 'https://api.open.fec.gov/developers/' }],
    }, noEmDash),
  );
  console.log(`Wrote ${committees.length} committees.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
