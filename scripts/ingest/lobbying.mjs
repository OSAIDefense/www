#!/usr/bin/env node
/**
 * Federal lobbying on AI, from Lobbying Disclosure Act filings.
 *
 *   Source: LDA API (https://lda.gov/api/v1/), filings whose specific
 *   lobbying issues mention "artificial intelligence".
 *
 * Writes public/data/influence/lobbying.json:
 *   - filing counts per quarter (a direct count from the API)
 *   - for the most recent quarter with data: clients, registrants and the
 *     income/expenses those filings report, de-duplicated so an amendment
 *     replaces the original report.
 *
 * Important caveat carried into the UI: reported income/expenses cover all
 * issues in a filing, not only AI.
 *
 * Env: LDA_API_KEY (optional; raises the rate limit).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { noEmDash } from '../lib/text.mjs';
import { join } from 'node:path';

const BASE = 'https://lda.gov/api/v1/filings/';
const KEY = process.env.LDA_API_KEY;
const OUT = join(process.cwd(), 'public', 'data', 'influence');
const ISSUE = 'artificial intelligence';
const PERIODS = ['first_quarter', 'second_quarter', 'third_quarter', 'fourth_quarter'];
const PLABEL = { first_quarter: 'Q1', second_quarter: 'Q2', third_quarter: 'Q3', fourth_quarter: 'Q4' };
const DELAY = KEY ? 600 : 4300;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, tries = 4) {
  for (let t = 0; t < tries; t++) {
    const res = await fetch(url, { headers: KEY ? { Authorization: `Token ${KEY}` } : {} });
    if (res.status === 429) {
      await sleep(15000 * (t + 1));
      continue;
    }
    if (!res.ok) throw new Error(`${url} → ${res.status}`);
    return res.json();
  }
  throw new Error(`${url} → rate limited`);
}

const q = (params) => `${BASE}?${new URLSearchParams({ filing_specific_lobbying_issues: ISSUE, ...params })}`;

async function main() {
  const now = new Date();
  const years = [now.getUTCFullYear() - 2, now.getUTCFullYear() - 1, now.getUTCFullYear()];
  const quarters = [];
  for (const y of years) {
    for (const p of PERIODS) {
      const d = await get(q({ filing_year: y, filing_period: p, page_size: 1 }));
      quarters.push({ year: y, period: PLABEL[p], key: p, filings: d.count });
      await sleep(DELAY);
    }
  }
  // Quarterly reports are due 20 days after each quarter ends, so the newest
  // quarter is usually incomplete: use the latest one with a full set.
  const peak = Math.max(...quarters.map((x) => x.filings));
  const latest = [...quarters].reverse().find((x) => x.filings >= peak * 0.6);
  if (!latest) throw new Error('No lobbying data found');
  console.log(`Paging ${latest.year} ${latest.period}: ${latest.filings} filings`);

  const filings = [];
  let url = q({ filing_year: latest.year, filing_period: latest.key, page_size: 25 });
  while (url) {
    const d = await get(url);
    filings.push(...d.results);
    url = d.next;
    process.stdout.write('.');
    await sleep(DELAY);
  }
  console.log();

  // Keep the newest report per registrant+client (amendments replace originals).
  const byPair = new Map();
  for (const f of filings) {
    // Registrations (RR) and terminations carry no quarterly amounts; keep quarterly reports.
    if (!/^Q[1-4]/.test(f.filing_type ?? '')) continue;
    const k = `${f.registrant?.id}|${f.client?.id}`;
    const prev = byPair.get(k);
    if (!prev || (f.dt_posted ?? '') > (prev.dt_posted ?? '')) byPair.set(k, f);
  }
  const reports = [...byPair.values()];
  const amount = (f) => Number(f.income ?? 0) + Number(f.expenses ?? 0);

  const clients = new Map();
  const registrants = new Map();
  const issues = new Map();
  for (const f of reports) {
    const c = f.client?.name?.trim() ?? 'Unknown';
    const cur = clients.get(c) ?? { name: c, amount: 0, filings: 0, registrants: new Set(), state: f.client?.state ?? null, url: f.filing_document_url };
    cur.amount += amount(f);
    cur.filings++;
    cur.registrants.add(f.registrant?.name?.trim());
    clients.set(c, cur);
    const r = f.registrant?.name?.trim() ?? 'Unknown';
    const rr = registrants.get(r) ?? { name: r, clients: new Set(), amount: 0 };
    rr.clients.add(c);
    rr.amount += amount(f);
    registrants.set(r, rr);
    for (const a of f.lobbying_activities ?? []) {
      if (!/artificial intelligence/i.test(a.description ?? '')) continue;
      issues.set(a.general_issue_code_display ?? a.general_issue_code, (issues.get(a.general_issue_code_display ?? a.general_issue_code) ?? 0) + 1);
    }
  }
  const topClients = [...clients.values()]
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 40)
    .map((c) => ({ name: c.name, amount: c.amount, filings: c.filings, registrants: [...c.registrants].filter(Boolean).slice(0, 6), state: c.state, example: c.url }));
  const topRegistrants = [...registrants.values()]
    .sort((a, b) => b.clients.size - a.clients.size)
    .slice(0, 25)
    .map((r) => ({ name: r.name, clients: r.clients.size, amount: r.amount }));

  await mkdir(OUT, { recursive: true });
  await writeFile(
    join(OUT, 'lobbying.json'),
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      issue: ISSUE,
      quarters,
      latest: {
        year: latest.year,
        period: latest.period,
        filings: latest.filings,
        reports: reports.length,
        uniqueClients: clients.size,
        uniqueRegistrants: registrants.size,
        totalReported: reports.reduce((s, f) => s + amount(f), 0),
        topClients,
        topRegistrants,
        issueAreas: [...issues.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12),
      },
      sources: [
        { label: 'Lobbying Disclosure Act filings, LDA.gov (Secretary of the Senate and Clerk of the House)', url: 'https://lda.gov/' },
        { label: 'LDA REST API', url: 'https://lda.gov/api/' },
      ],
    }, noEmDash),
  );
  console.log(`Wrote lobbying summary: ${reports.length} reports, ${clients.size} clients.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
