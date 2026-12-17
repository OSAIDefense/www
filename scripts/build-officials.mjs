#!/usr/bin/env node
/**
 * Builds the representative-lookup data from official government and open civic sources:
 *
 *   U.S. Senate        https://www.senate.gov/general/contact_information/senators_cfm.xml
 *   U.S. House         https://clerk.house.gov/xml/lists/MemberData.xml   (Office of the Clerk)
 *   State legislators  https://data.openstates.org/people/current/<st>.csv (Open States)
 *   ZIP→district       U.S. Census Bureau 2020 ZCTA relationship files for the
 *                      119th Congress and 2024 state legislative districts
 *
 * Output (gitignored, rebuilt on every deploy):
 *   public/data/officials/meta.json          sources + fetch timestamps
 *   public/data/officials/senate.json        senators by state
 *   public/data/officials/house.json         House members by state+district
 *   public/data/officials/state/<st>.json    state legislators by chamber+district
 *   public/data/zip/<3-digit>.json           ZCTA → districts, sharded by prefix
 *
 * Nothing is typed in by hand: if a federal or Census source fails, the build fails loudly
 * rather than publishing stale or invented contact details.
 */
import { mkdir, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { noEmDash } from './lib/text.mjs';
import { OPENSTATES_JURISDICTIONS, parseOfficesFromYaml, parseStateOfficialsCsv } from './lib/state-officials.mjs';
import { join } from 'node:path';

const OUT = join(process.cwd(), 'public', 'data');
const UA = { 'user-agent': 'osaidefense-site-build (+https://osaidefense.org)' };
const CENSUS = 'https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld';
const OPENSTATES = 'https://data.openstates.org/people/current';

const SOURCES = {
  senate: 'https://www.senate.gov/general/contact_information/senators_cfm.xml',
  house: 'https://clerk.house.gov/xml/lists/MemberData.xml',
  houseDirectory: 'https://www.house.gov/representatives',
  openstates: 'https://open.pluralpolicy.com/data/legislator-csv/',
  openstatesPeople: 'https://github.com/openstates/people/archive/refs/heads/main.tar.gz',
  censusGeocoder: 'https://geocoding.geo.census.gov/geocoder/',
  cd: `${CENSUS}/tab20_cd11920_zcta520_natl.txt`,
  sldu: `${CENSUS}/tab20_sldu202420_zcta520_natl.txt`,
  sldl: `${CENSUS}/tab20_sldl202420_zcta520_natl.txt`,
};

const FIPS = {
  '01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA', '08': 'CO', '09': 'CT', '10': 'DE', '11': 'DC',
  '12': 'FL', '13': 'GA', '15': 'HI', '16': 'ID', '17': 'IL', '18': 'IN', '19': 'IA', '20': 'KS', '21': 'KY',
  '22': 'LA', '23': 'ME', '24': 'MD', '25': 'MA', '26': 'MI', '27': 'MN', '28': 'MS', '29': 'MO', '30': 'MT',
  '31': 'NE', '32': 'NV', '33': 'NH', '34': 'NJ', '35': 'NM', '36': 'NY', '37': 'NC', '38': 'ND', '39': 'OH',
  '40': 'OK', '41': 'OR', '42': 'PA', '44': 'RI', '45': 'SC', '46': 'SD', '47': 'TN', '48': 'TX', '49': 'UT',
  '50': 'VT', '51': 'VA', '53': 'WA', '54': 'WV', '55': 'WI', '56': 'WY', '60': 'AS', '66': 'GU', '69': 'MP',
  '72': 'PR', '78': 'VI',
};

async function fetchWithRetry(url, retries = 3) {
  let lastErr;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers: UA });
      if (res.ok) return res;
      const retryable = res.status === 429 || res.status >= 500;
      lastErr = new Error(`${url} → HTTP ${res.status}`);
      if (!retryable || attempt === retries) throw lastErr;
    } catch (err) {
      lastErr = err;
      if (attempt === retries) throw err;
    }
    await new Promise((r) => setTimeout(r, 500 * 2 ** (attempt - 1)));
  }
  throw lastErr;
}

async function get(url) {
  const res = await fetchWithRetry(url);
  return res.text();
}

const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  return m ? decode(m[1].trim()) : '';
};
const decode = (s) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, ' ');

function parseSenate(xml) {
  const out = {};
  for (const m of xml.matchAll(/<member>([\s\S]*?)<\/member>/g)) {
    const x = m[1];
    const state = tag(x, 'state');
    const contact = tag(x, 'email');
    (out[state] ??= []).push({
      name: `${tag(x, 'first_name')} ${tag(x, 'last_name')}`.trim(),
      party: tag(x, 'party'),
      state,
      class: tag(x, 'class'),
      phone: tag(x, 'phone'),
      office: tag(x, 'address'),
      website: tag(x, 'website'),
      contactForm: /^https?:/.test(contact) ? contact : null,
      bioguide: tag(x, 'bioguide_id'),
    });
  }
  const n = Object.values(out).flat().length;
  if (n < 90) throw new Error(`Senate directory looks incomplete (${n} senators)`);
  return out;
}

const BUILDINGS = {
  CHOB: 'Cannon House Office Building',
  LHOB: 'Longworth House Office Building',
  RHOB: 'Rayburn House Office Building',
  'CAPITOL': 'U.S. Capitol',
};

function parseHouse(xml) {
  const out = {};
  for (const m of xml.matchAll(/<member>([\s\S]*?)<\/member>/g)) {
    const x = m[1];
    const sd = tag(x, 'statedistrict');
    const info = tag(x, 'member-info');
    const name = tag(info, 'official-name');
    const bld = tag(info, 'office-building');
    const room = tag(info, 'office-room');
    out[sd] = name
      ? {
          name,
          party: tag(info, 'party'),
          stateDistrict: sd,
          district: tag(info, 'district'),
          phone: tag(info, 'phone'),
          office: room ? `${room} ${BUILDINGS[bld] ?? bld}, Washington, DC 20515` : null,
          bioguide: tag(info, 'bioguideID'),
        }
      : { vacant: true, stateDistrict: sd };
  }
  const n = Object.keys(out).length;
  if (n < 430) throw new Error(`House directory looks incomplete (${n} seats)`);
  const publishDate = (xml.match(/publish-date="([^"]+)"/) ?? [])[1] ?? null;
  return { seats: out, publishDate };
}

/**
 * house.gov's directory lists each member's official website next to the
 * same DC phone number the Clerk publishes, so the phone joins the two.
 */
function parseHouseSites(html) {
  const sites = new Map();
  for (const row of html.split('<tr').slice(1)) {
    const href = (row.match(/<a href="(https?:\/\/[a-z0-9-]+\.house\.gov\/?)"/i) ?? [])[1];
    const phone = (row.match(/\(\d{3}\) \d{3}-\d{4}/) ?? [])[0];
    if (href && phone) sites.set(phone, href.replace(/\/$/, ''));
  }
  if (sites.size < 400) throw new Error(`house.gov directory looks incomplete (${sites.size} sites)`);
  return sites;
}

/** Parse a Census ZCTA relationship file into zcta → [[districtKey, share]]. */
function parseRel(text, kind) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  const head = lines[0].split('|');
  const col = (re) => head.findIndex((h) => re.test(h));
  const iGeo = col(/^GEOID_(CD|SLD)/);
  const iName = col(/^NAMELSAD_(CD|SLD)/);
  const iZ = col(/^GEOID_ZCTA5/);
  const iZArea = col(/^AREALAND_ZCTA5/);
  const iPart = head.indexOf('AREALAND_PART');
  const map = new Map();
  for (const line of lines.slice(1)) {
    if (!line) continue;
    const c = line.split('|');
    const z = c[iZ];
    const geo = c[iGeo];
    if (!z || !geo) continue;
    const zArea = Number(c[iZArea]) || 0;
    const part = Number(c[iPart]) || 0;
    if (zArea > 0 && part === 0) continue;
    const share = zArea > 0 ? Math.round((part / zArea) * 1000) / 1000 : 1;
    const st = FIPS[geo.slice(0, 2)];
    if (!st) continue;
    let key;
    if (kind === 'cd') {
      let dist = geo.slice(2);
      if (dist === '98' || dist === 'ZZ') dist = '00';
      key = `${st}${dist}`;
    } else {
      key = `${st}|${c[iName]}`;
    }
    const arr = map.get(z) ?? [];
    const existing = arr.find((a) => a[0] === key);
    if (existing) existing[1] = Math.min(1, existing[1] + share);
    else arr.push([key, share]);
    map.set(z, arr);
  }
  for (const arr of map.values()) arr.sort((a, b) => b[1] - a[1]);
  if (map.size < 25000) throw new Error(`${kind} relationship file looks incomplete (${map.size} ZCTAs)`);
  return map;
}

/** Run an async worker over items with bounded concurrency. */
async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const idx = next++;
      results[idx] = await fn(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/**
 * Download the public `openstates/people` tarball and extract `offices` by
 * person ID so capitol phone numbers and office addresses (currently blank in
 * Open States' CSV export) are populated for state legislators.
 */
async function fetchOpenStatesOffices() {
  try {
    const res = await fetchWithRetry(SOURCES.openstatesPeople);
    const tar = gunzipSync(Buffer.from(await res.arrayBuffer()));
    const byId = new Map();
    let pos = 0;
    let paxPath = null;

    while (pos + 512 <= tar.length) {
      const header = tar.subarray(pos, pos + 512);
      if (header.every((b) => b === 0)) break;
      const rawName = header.subarray(0, 100).toString('utf8').replace(/\0.*$/, '');
      const prefix = header.subarray(345, 500).toString('utf8').replace(/\0.*$/, '');
      const size = parseInt(header.subarray(124, 136).toString('utf8').replace(/\0.*$/, '').trim(), 8) || 0;
      const type = String.fromCharCode(header[156]);
      pos += 512;
      const body = tar.subarray(pos, pos + size);
      pos += Math.ceil(size / 512) * 512;

      if (type === 'x') {
        const m = body.toString('utf8').match(/path=([^\n]+)/);
        if (m) paxPath = m[1];
        continue;
      }
      const fullName = paxPath ?? (prefix ? `${prefix}/${rawName}` : rawName);
      paxPath = null;
      if ((type === '0' || type === '\0') && /\/data\/[a-z]{2}\/legislature\/[^/]+\.yml$/.test(fullName)) {
        const parsed = parseOfficesFromYaml(body.toString('utf8'));
        if (parsed?.offices.length) byId.set(parsed.id, parsed.offices);
      }
    }
    if (byId.size < 6500) {
      console.warn(`Warning: openstates/people archive looks incomplete (${byId.size} office records); continuing without capitol office backfill.`);
      return new Map();
    }
    return byId;
  } catch (err) {
    console.warn(`Warning: could not fetch openstates/people capitol offices (${err.message}); continuing with Open States CSVs only.`);
    return new Map();
  }
}

/**
 * Fetch and parse Open States current state legislator CSVs for all 50 states, DC, and PR.
 * Never fails the build. A state that can't be fetched, or has under 10 rows, is left
 * out here; writeStateFiles() decides whether to keep its last good file. With no file,
 * the lookup page falls back to listing that state's district numbers. `officesOk` is
 * false when the capitol phone and office backfill failed.
 */
async function fetchStateOfficials() {
  try {
    const [officesById, csvs] = await Promise.all([
      fetchOpenStatesOffices(),
      mapLimit(OPENSTATES_JURISDICTIONS, 8, async (st) => {
        try {
          return [st, st.toLowerCase(), await get(`${OPENSTATES}/${st.toLowerCase()}.csv`)];
        } catch (err) {
          console.warn(`Warning: skipping ${st} state legislators (${err.message}).`);
          return null;
        }
      }),
    ]);
    const entries = [];
    for (const [st, code, csv] of csvs.filter(Boolean)) {
      const parsed = parseStateOfficialsCsv(csv, officesById);
      // The smallest body here is the D.C. Council (13 members); fewer rows means a truncated download.
      if (parsed.count < 10) console.warn(`Warning: skipping ${st} state legislators (only ${parsed.count} rows).`);
      else entries.push([code, parsed]);
    }
    const total = entries.reduce((sum, [, d]) => sum + d.count, 0);
    if (total < 6500) console.warn(`Warning: the state legislator directory looks incomplete (${total} officials).`);
    return { entries, total, officesOk: officesById.size > 0 };
  } catch (err) {
    console.warn(`Warning: no state legislator cards this time (${err.message}).`);
    return { entries: [], total: 0, officesOk: false };
  }
}

/** How long a state's legislators may stay up after its downloads start failing, before the page falls back to the district list. */
const STATE_STALE_DAYS = 21;
const UNICAMERAL = new Set(['dc', 'ne']);
const seats = (chamber) => Object.values(chamber ?? {}).reduce((n, list) => n + list.length, 0);

/**
 * Write each state's legislator file, keeping the last good one when this run's copy looks
 * worse: download failed, no capitol phones (office backfill down), a chamber missing, or
 * under 80% of the previous count (Open States mid-update). A file kept for more than
 * STATE_STALE_DAYS is removed so nobody is shown departed lawmakers. Each kept or dropped
 * state is a GitHub Actions warning, so it shows on the run.
 */
async function writeStateFiles({ entries, officesOk }) {
  const dir = join(OUT, 'officials', 'state');
  const fresh = new Map(entries);
  const now = new Date();
  const written = [];
  const kept = [];
  const dropped = [];
  // Plain log lines per state; one GitHub annotation summary at the end (GitHub shows at most 10 per step).
  const warn = (msg) => console.warn(`Warning: ${msg}`);
  for (const code of OPENSTATES_JURISDICTIONS.map((st) => st.toLowerCase())) {
    const file = join(dir, `${code}.json`);
    // A missing or damaged file counts as no earlier copy.
    const prev = await readFile(file, 'utf8').then(
      (t) => {
        try {
          return JSON.parse(t);
        } catch {
          return null;
        }
      },
      () => null,
    );
    const next = fresh.get(code);
    let why = null;
    if (!next) why = 'download failed';
    else if (!officesOk) why = 'capitol phone and office data unavailable';
    else if (!UNICAMERAL.has(code) && (!seats(next.upper) || !seats(next.lower))) why = 'a chamber is missing';
    else if (prev && ['upper', 'lower'].some((c) => seats(next[c]) < 0.8 * seats(prev[c])))
      why = `only ${seats(next.upper)}+${seats(next.lower)} legislators, down from ${seats(prev.upper)}+${seats(prev.lower)}`;
    if (!why || !prev) {
      if (!next) {
        warn(`${code.toUpperCase()}: download failed and there is no earlier copy; the page lists district numbers only.`);
      } else {
        await writeFile(file, JSON.stringify({ fetchedAt: now.toISOString(), upper: next.upper, lower: next.lower }, noEmDash));
        written.push(code);
        if (why) warn(`${code.toUpperCase()}: published anyway (${why}), no earlier copy to keep.`);
      }
      continue;
    }
    // Files from before fetchedAt was recorded count as fresh from this run's start.
    // A damaged or future date counts as too old, so it can't keep a file forever.
    const raw = prev.fetchedAt ? (now - new Date(prev.fetchedAt)) / 86400000 : 0;
    const age = Number.isFinite(raw) && raw >= 0 ? raw : STATE_STALE_DAYS + 1;
    if (age > STATE_STALE_DAYS) {
      await rm(file, { force: true });
      dropped.push(code);
      warn(`${code.toUpperCase()}: ${why}; the last good copy is ${Number.isFinite(raw) && raw >= 0 ? `${Math.floor(age)} days old` : 'undated'}, so it was removed.`);
    } else {
      if (!prev.fetchedAt) await writeFile(file, JSON.stringify({ fetchedAt: now.toISOString(), ...prev }, noEmDash));
      kept.push(code);
      warn(`${code.toUpperCase()}: ${why}; kept the copy from ${(prev.fetchedAt ?? now.toISOString()).slice(0, 10)}.`);
    }
  }
  // Remove files for any jurisdiction no longer in the list.
  const known = new Set(OPENSTATES_JURISDICTIONS.map((st) => `${st.toLowerCase()}.json`));
  for (const f of await readdir(dir)) if (f.endsWith('.json') && !known.has(f)) await rm(join(dir, f), { force: true });
  if (kept.length || dropped.length)
    console.warn(`::warning title=State legislators::Kept earlier copies for ${kept.length} and removed ${dropped.length}: ${[...kept, ...dropped].join(', ').toUpperCase()}.`);
  return { written, kept, dropped };
}

async function main() {
  const fetchedAt = new Date().toISOString();
  console.log('Fetching official directories…');
  const [senXml, houseXml, houseHtml, cdTxt, sluTxt, sllTxt, stateOfficials] = await Promise.all([
    get(SOURCES.senate),
    get(SOURCES.house),
    get(SOURCES.houseDirectory),
    get(SOURCES.cd),
    get(SOURCES.sldu),
    get(SOURCES.sldl),
    fetchStateOfficials(),
  ]);
  const senate = parseSenate(senXml);
  const house = parseHouse(houseXml);
  const sites = parseHouseSites(houseHtml);
  let matched = 0;
  for (const seat of Object.values(house.seats)) {
    if (!seat.vacant && sites.has(seat.phone)) {
      seat.website = sites.get(seat.phone);
      matched++;
    }
  }
  console.log(`Matched ${matched} House websites from house.gov`);
  const cd = parseRel(cdTxt, 'cd');
  const sldu = parseRel(sluTxt, 'sld');
  const sldl = parseRel(sllTxt, 'sld');

  await rm(join(OUT, 'zip'), { recursive: true, force: true });
  // officials/state is not cleared: a state that failed this run keeps its last good file.
  await mkdir(join(OUT, 'zip'), { recursive: true });
  await mkdir(join(OUT, 'officials', 'state'), { recursive: true });

  const shards = {};
  const all = new Set([...cd.keys(), ...sldu.keys(), ...sldl.keys()]);
  for (const z of all) {
    const entry = {};
    if (cd.has(z)) entry.cd = cd.get(z);
    if (sldu.has(z)) entry.u = sldu.get(z).map(([k, s]) => [k.split('|')[1], s, k.split('|')[0]]);
    if (sldl.has(z)) entry.l = sldl.get(z).map(([k, s]) => [k.split('|')[1], s, k.split('|')[0]]);
    (shards[z.slice(0, 3)] ??= {})[z] = entry;
  }
  await Promise.all(Object.entries(shards).map(([p, d]) => writeFile(join(OUT, 'zip', `${p}.json`), JSON.stringify(d, noEmDash))));
  const state = await writeStateFiles(stateOfficials);

  await writeFile(join(OUT, 'officials', 'senate.json'), JSON.stringify(senate, noEmDash));
  await writeFile(join(OUT, 'officials', 'house.json'), JSON.stringify(house.seats, noEmDash));
  await writeFile(
    join(OUT, 'officials', 'meta.json'),
    JSON.stringify(
      {
        fetchedAt,
        housePublishDate: house.publishDate,
        sources: [
          { label: 'U.S. Senate, Senators’ contact information (XML)', url: SOURCES.senate },
          { label: 'Office of the Clerk, U.S. House of Representatives, Member data (XML)', url: SOURCES.house },
          { label: 'U.S. House of Representatives, Directory of Representatives (member websites)', url: SOURCES.houseDirectory },
          { label: 'Open States, Current state legislators (CSV)', url: SOURCES.openstates },
          { label: 'Open States, People directory (capitol offices and phones)', url: 'https://github.com/openstates/people' },
          { label: 'U.S. Census Bureau Geocoder (optional street-address district matching)', url: SOURCES.censusGeocoder },
          { label: 'U.S. Census Bureau, 2020 ZCTA to 119th Congressional District relationship file', url: SOURCES.cd },
          { label: 'U.S. Census Bureau, 2020 ZCTA to 2024 State Legislative District (upper) relationship file', url: SOURCES.sldu },
          { label: 'U.S. Census Bureau, 2020 ZCTA to 2024 State Legislative District (lower) relationship file', url: SOURCES.sldl },
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    `Wrote ${Object.values(senate).flat().length} senators, ${Object.keys(house.seats).length} House seats, ${all.size} ZCTAs in ${Object.keys(shards).length} shards. State legislators: ${state.written.length} jurisdictions updated, ${state.kept.length} kept from an earlier run${state.kept.length ? ` (${state.kept.join(', ')})` : ''}, ${state.dropped.length} dropped${state.dropped.length ? ` (${state.dropped.join(', ')})` : ''}.`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
