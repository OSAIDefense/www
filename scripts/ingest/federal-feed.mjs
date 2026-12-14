#!/usr/bin/env node
/**
 * All-in-one federal feed: every bill and resolution in the current Congress
 * whose title mentions AI-related terms, with status from official data.
 *
 *   Discovery: GovInfo search API (api.govinfo.gov), collection BILLS
 *   Status:    GovInfo BILLSTATUS bulk XML (the data behind Congress.gov)
 *
 * Writes public/data/feed/federal.json. Facts only, no analysis: the
 * curated tracker (src/content/legislation) is where reviewed entries live.
 *
 * Env: GOVINFO_API_KEY (an api.data.gov key; falls back to DEMO_KEY, which
 * is heavily rate limited), CONGRESS (default 119).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { noEmDash } from '../lib/text.mjs';
import { join } from 'node:path';

const KEY = process.env.GOVINFO_API_KEY || 'DEMO_KEY';
const CONGRESS = process.env.CONGRESS || '119';
const OUT = join(process.cwd(), 'public', 'data', 'feed');
const TERMS = [
  '"artificial intelligence"',
  '"machine learning"',
  'deepfake',
  'deepfakes',
  '"automated decision"',
  '"algorithmic"',
  'chatbot',
  'chatbots',
  '"generative AI"',
  '"AI"',
];
const TYPE_LABEL = { s: 'S.', hr: 'H.R.', sres: 'S.Res.', hres: 'H.Res.', sjres: 'S.J.Res.', hjres: 'H.J.Res.', sconres: 'S.Con.Res.', hconres: 'H.Con.Res.' };
const CG_TYPE = { s: 'senate-bill', hr: 'house-bill', sres: 'senate-resolution', hres: 'house-resolution', sjres: 'senate-joint-resolution', hjres: 'house-joint-resolution', sconres: 'senate-concurrent-resolution', hconres: 'house-concurrent-resolution' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function search(term) {
  const ids = new Set();
  let offsetMark = '*';
  for (let page = 0; page < 20 && offsetMark; page++) {
    const res = await fetch(`https://api.govinfo.gov/search?api_key=${KEY}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: `collection:BILLS congress:${CONGRESS} title:(${term})`, pageSize: 100, offsetMark }),
    });
    if (!res.ok) throw new Error(`GovInfo search ${res.status}: ${await res.text()}`);
    const d = await res.json();
    for (const r of d.results ?? []) {
      const m = r.packageId.match(/^BILLS-(\d+)([a-z]+?)(\d+)[a-z]+$/);
      if (m) ids.add(`${m[2]}${m[3]}`);
    }
    offsetMark = d.results?.length === 100 ? d.offsetMark : null;
    await sleep(400);
  }
  return ids;
}

const tag = (x, n) => (x.match(new RegExp(`<${n}>([\\s\\S]*?)</${n}>`)) ?? [])[1]?.trim() ?? null;

async function status(id) {
  const type = id.match(/^[a-z]+/)[0];
  const url = `https://www.govinfo.gov/bulkdata/BILLSTATUS/${CONGRESS}/${type}/BILLSTATUS-${CONGRESS}${id}.xml`;
  const res = await fetch(url);
  if (!res.ok) return null;
  // These come first in the file and have titles and actions of their own.
  const x = ['relatedBills', 'amendments', 'cboCostEstimates', 'committeeReports', 'summaries'].reduce(
    (xml, n) => xml.replace(new RegExp(`<${n}>[\\s\\S]*</${n}>`), ''),
    await res.text(),
  );
  const num = id.slice(type.length);
  const sponsorBlock = tag(x, 'sponsors') ?? '';
  const latest = tag(x, 'latestAction') ?? '';
  const titleShort = [...x.matchAll(/<item>\s*<titleType>(Short Title\(s\) as Introduced|Display Title)<\/titleType>\s*<title>([\s\S]*?)<\/title>/g)];
  const committees = [...(tag(x, 'committees') ?? '').matchAll(/<name>([\s\S]*?)<\/name>/g)].map((m) => m[1].trim());
  const laws = tag(x, 'laws');
  const actionsXml = tag(x, 'actions') ?? '';
  const passedHouse = /Passed\/agreed to in House|passed House/i.test(actionsXml);
  const passedSenate = /Passed\/agreed to in Senate|passed Senate/i.test(actionsXml);
  const vetoed = /Vetoed by President/i.test(actionsXml);
  const reported = /Reported by|Ordered to be Reported|Placed on (the )?(Senate Legislative|Union|House) Calendar/i.test(actionsXml);
  const stage = laws
    ? 'enacted'
    : vetoed
      ? 'vetoed'
      : passedHouse && passedSenate
        ? 'passed-both'
        : passedHouse || passedSenate
          ? 'passed-one'
          : reported
            ? 'reported'
            : committees.length
              ? 'in-committee'
              : 'introduced';
  return {
    id: `us-${CONGRESS}-${id}`,
    j: 'federal',
    chamber: type.startsWith('h') ? 'House' : 'Senate',
    kind: /res/.test(type) ? 'resolution' : 'bill',
    number: `${TYPE_LABEL[type] ?? type.toUpperCase()} ${num}`,
    title: (titleShort.find((t) => t[1].startsWith('Short'))?.[2] ?? tag(x, 'title') ?? '').replace(/\s+/g, ' ').trim(),
    sponsor: (tag(sponsorBlock, 'fullName') ?? '').replace(/\s+/g, ' '),
    introduced: tag(x, 'introducedDate'),
    stage,
    latest: { date: tag(latest, 'actionDate'), text: (tag(latest, 'text') ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').slice(0, 400) },
    committees: [...new Set(committees)].slice(0, 6),
    policyArea: tag(tag(x, 'policyArea') ?? '', 'name'),
    url: `https://www.congress.gov/bill/${CONGRESS}th-congress/${CG_TYPE[type]}/${num}`,
    source: url,
  };
}

async function main() {
  const ids = new Set();
  const other = new Set(); // found by a term other than plain "AI"
  for (const t of TERMS) {
    try {
      const found = await search(t);
      found.forEach((i) => ids.add(i));
      if (t !== '"AI"') found.forEach((i) => other.add(`us-${CONGRESS}-${i}`));
      console.log(`${t}: ${found.size} bills`);
    } catch (e) {
      console.warn(`search failed for ${t}: ${e.message}`);
    }
  }
  if (ids.size === 0) throw new Error('No bills found; refusing to overwrite the feed with nothing.');
  const out = [];
  const list = [...ids];
  for (let i = 0; i < list.length; i += 8) {
    const batch = await Promise.all(list.slice(i, i + 8).map((id) => status(id).catch(() => null)));
    // "AI/AN" means American Indian and Alaska Native.
    out.push(...batch.filter((b) => b && (other.has(b.id) || !/\bAI\/AN\b/.test(b.title))));
  }
  out.sort((a, b) => (b.latest.date ?? '').localeCompare(a.latest.date ?? ''));
  await mkdir(OUT, { recursive: true });
  await writeFile(
    join(OUT, 'federal.json'),
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      congress: CONGRESS,
      method: `Bills and resolutions in the ${CONGRESS}th Congress whose official titles match: ${TERMS.join(', ')}. Status from GovInfo BILLSTATUS data.`,
      sources: [
        { label: 'GovInfo search API (U.S. Government Publishing Office)', url: 'https://api.govinfo.gov/docs/' },
        { label: 'GovInfo BILLSTATUS bulk data', url: `https://www.govinfo.gov/bulkdata/BILLSTATUS/${CONGRESS}` },
      ],
      items: out,
    }, noEmDash),
  );
  console.log(`Wrote ${out.length} federal items.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
