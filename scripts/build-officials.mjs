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
 * Nothing is typed in by hand: if a source fails, the build fails loudly
 * rather than publishing stale or invented contact details.
 */
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { noEmDash } from './lib/text.mjs';
import { OPENSTATES_JURISDICTIONS, parseStateOfficialsCsv } from './lib/state-officials.mjs';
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

async function get(url) {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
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

/** Fetch and parse Open States current state legislator CSVs for all 50 states, DC, and PR. */
async function fetchStateOfficials() {
  const entries = await mapLimit(OPENSTATES_JURISDICTIONS, 8, async (st) => {
    const code = st.toLowerCase();
    const csv = await get(`${OPENSTATES}/${code}.csv`);
    const parsed = parseStateOfficialsCsv(csv);
    if (parsed.count === 0) throw new Error(`Open States ${st} legislator CSV looks empty`);
    return [code, parsed];
  });
  const total = entries.reduce((sum, [, d]) => sum + d.count, 0);
  if (total < 6500) throw new Error(`Open States legislator directory looks incomplete (${total} officials)`);
  return { entries, total };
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
  await rm(join(OUT, 'officials', 'state'), { recursive: true, force: true });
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
  await Promise.all(
    stateOfficials.entries.map(([code, { upper, lower }]) =>
      writeFile(join(OUT, 'officials', 'state', `${code}.json`), JSON.stringify({ upper, lower }, noEmDash)),
    ),
  );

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
    `Wrote ${Object.values(senate).flat().length} senators, ${Object.keys(house.seats).length} House seats, ${stateOfficials.total} state legislators in ${stateOfficials.entries.length} jurisdictions, ${all.size} ZCTAs in ${Object.keys(shards).length} shards.`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
