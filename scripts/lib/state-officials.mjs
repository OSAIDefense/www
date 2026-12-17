/**
 * Pure CSV/YAML parsing, contact selection, Census Geocoder response parsing,
 * and district matching helpers for state legislator lookup.
 *
 * Kept free of Node built-ins so both `scripts/build-officials.mjs` and the
 * client-side `RepLookup` component share one tested implementation.
 */

export const OPENSTATES_JURISDICTIONS = [
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY',
  'LA', 'ME', 'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH',
  'OK', 'OR', 'PA', 'PR', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY',
];

const FIPS_TO_STATE = {
  '01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA', '08': 'CO', '09': 'CT', '10': 'DE', '11': 'DC',
  '12': 'FL', '13': 'GA', '15': 'HI', '16': 'ID', '17': 'IL', '18': 'IN', '19': 'IA', '20': 'KS', '21': 'KY',
  '22': 'LA', '23': 'ME', '24': 'MD', '25': 'MA', '26': 'MI', '27': 'MN', '28': 'MS', '29': 'MO', '30': 'MT',
  '31': 'NE', '32': 'NV', '33': 'NH', '34': 'NJ', '35': 'NM', '36': 'NY', '37': 'NC', '38': 'ND', '39': 'OH',
  '40': 'OK', '41': 'OR', '42': 'PA', '44': 'RI', '45': 'SC', '46': 'SD', '47': 'TN', '48': 'TX', '49': 'UT',
  '50': 'VT', '51': 'VA', '53': 'WA', '54': 'WV', '55': 'WI', '56': 'WY', '60': 'AS', '66': 'GU', '69': 'MP',
  '72': 'PR', '78': 'VI',
};

const ORDINALS = {
  '1st': 'first', '2nd': 'second', '3rd': 'third', '4th': 'fourth', '5th': 'fifth',
  '6th': 'sixth', '7th': 'seventh', '8th': 'eighth', '9th': 'ninth', '10th': 'tenth',
  '11th': 'eleventh', '12th': 'twelfth', '13th': 'thirteenth', '14th': 'fourteenth', '15th': 'fifteenth',
  '16th': 'sixteenth', '17th': 'seventeenth', '18th': 'eighteenth', '19th': 'nineteenth', '20th': 'twentieth',
  '21st': 'twenty first', '22nd': 'twenty second', '23rd': 'twenty third', '24th': 'twenty fourth', '25th': 'twenty fifth',
  '26th': 'twenty sixth', '27th': 'twenty seventh', '28th': 'twenty eighth', '29th': 'twenty ninth', '30th': 'thirtieth',
  '31st': 'thirty first', '32nd': 'thirty second', '33rd': 'thirty third', '34th': 'thirty fourth', '35th': 'thirty fifth',
  '36th': 'thirty sixth', '37th': 'thirty seventh', '38th': 'thirty eighth', '39th': 'thirty ninth', '40th': 'fortieth',
};

const ASSEMBLY_STATES = new Set(['CA', 'NJ', 'NV', 'NY', 'WI']);
const DELEGATE_STATES = new Set(['MD', 'VA', 'WV']);

/** Parse RFC 4180 CSV text into an array of header-keyed objects. */
export function parseCsv(text) {
  const clean = String(text ?? '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      // Ignore CR in CRLF line endings.
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim());
  const out = [];
  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r];
    if (!cells.some((c) => c.trim() !== '')) continue;
    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      if (headers[c]) obj[headers[c]] = cells[c] ?? '';
    }
    out.push(obj);
  }
  return out;
}

const cleanText = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

function unquoteYaml(v) {
  const s = String(v ?? '').trim();
  if (s.startsWith("'") && s.endsWith("'") && s.length >= 2) {
    return s.slice(1, -1).replace(/''/g, "'").trim();
  }
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    return s.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\').trim();
  }
  return s;
}

/**
 * Extract `id` and `offices` (classification, address, voice) from an
 * Open States `people` YAML record. Used to backfill capitol phone numbers
 * and office addresses omitted from the Open States CSV export.
 */
export function parseOfficesFromYaml(yml) {
  const text = String(yml ?? '');
  const idMatch = text.match(/^id:\s*(.+)$/m);
  if (!idMatch) return null;
  const id = unquoteYaml(idMatch[1]);
  if (!id) return null;

  const officesIdx = text.search(/^offices:\s*$/m);
  if (officesIdx === -1) return { id, offices: [] };

  const lines = text.slice(officesIdx).split(/\r?\n/).slice(1);
  const offices = [];
  let current = null;
  for (const line of lines) {
    if (/^[a-zA-Z_][a-zA-Z0-9_-]*:/.test(line)) break;
    const item = line.match(/^\s*-\s+([a-zA-Z_]+):\s*(.*)$/);
    if (item) {
      current = { [item[1]]: unquoteYaml(item[2]) };
      offices.push(current);
      continue;
    }
    const prop = line.match(/^\s+([a-zA-Z_]+):\s*(.*)$/);
    if (prop && current) {
      current[prop[1]] = unquoteYaml(prop[2]);
    }
  }
  return { id, offices };
}

/** Normalize Open States party strings to short codes when standard, or preserve specific labels. */
export function normalizeParty(raw) {
  const p = cleanText(raw);
  if (!p) return '';
  if (/^Republican(?:[\s/,-]|$)/i.test(p)) return 'R';
  if (/^Democratic(?:[\s/,-]|$)/i.test(p)) return 'D';
  if (/^Independent(?:[\s/,-]|$)/i.test(p)) return 'I';
  return p;
}

/** Prefer capitol voice phone over district voice phone. */
export function pickPhone(row) {
  for (const raw of [row?.capitol_voice, row?.district_voice]) {
    const first = String(raw ?? '')
      .split(';')
      .map(cleanText)
      .find(Boolean);
    if (first) return first;
  }
  return undefined;
}

/** Prefer capitol office address over district office address. */
export function pickOffice(row) {
  for (const raw of [row?.capitol_address, row?.district_address]) {
    const first = String(raw ?? '')
      .split(';')
      .map(cleanText)
      .find(Boolean);
    if (first) return first;
  }
  return undefined;
}

/** Extract the first valid email address from an Open States email field. */
export function pickEmail(row) {
  const parts = String(row?.email ?? '')
    .split(/[;,]/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.find((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
}

/**
 * Choose the best official website URL from Open States' semicolon-separated
 * `links` field. Prefers `.gov`, then `.us` government hosts, before falling
 * back to the first valid http(s) URL.
 */
export function pickOfficialWebsite(links) {
  const urls = String(links ?? '')
    .split(';')
    .map((u) => u.trim())
    .filter((u) => {
      if (!/^https?:\/\//i.test(u)) return false;
      try {
        new URL(u);
        return true;
      } catch {
        return false;
      }
    });
  if (!urls.length) return undefined;

  const score = (u) => {
    const parsed = new URL(u);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.replace(/\/+$/, '');
    const segments = path.split('/').filter(Boolean);
    let s = 0;
    if (host.endsWith('.gov')) s += 30;
    else if (host.endsWith('.us')) s += 20;
    if (parsed.protocol === 'https:') s += 2;
    // Prefer specific legislator profile/contact pages over generic index pages or `?sh=email`.
    if (segments.length >= 2 || (parsed.search && !parsed.search.includes('sh=email'))) s += 4;
    if (/^\/(?:senators-committees|senators|representatives|members|legislators)?$/i.test(path)) s -= 6;
    if (parsed.pathname === '/mem/' && parsed.search.includes('sh=email')) s -= 6;
    return s;
  };

  let best = urls[0];
  let bestScore = score(best);
  for (let i = 1; i < urls.length; i++) {
    const s = score(urls[i]);
    if (s > bestScore) {
      best = urls[i];
      bestScore = s;
    }
  }
  return best;
}

/**
 * Normalize a Census SLD name (e.g. "State Senate District 40", "Assembly District 01",
 * "Third Suffolk District", "State Legislative Subdistrict 37B") or an Open States
 * `current_district` value into a shared canonical lookup key.
 */
export function normalizeDistrictKey(label) {
  if (!label) return '';
  let x = String(label).toLowerCase().trim();
  if (!x || /not defined/.test(x)) return '';

  // Strip Census chamber/district prefixes.
  x = x.replace(/^state\s+(?:senate|house|representative|legislative)\s+(?:sub)?district\s+/, '');
  x = x.replace(/^legislative\s+\((?:senate|house)\)\s+(?:sub)?district\s+/, '');
  x = x.replace(/^(?:assembly|delegate|senate|house|representative)\s+(?:sub)?district\s+/, '');

  // Strip Census chamber/district suffixes.
  x = x.replace(/\s+(?:senatorial|state\s+house|state\s+senate|representative|assembly)\s+(?:sub)?district$/, '');
  x = x.replace(/\s+(?:sub)?district$/, '');

  // Normalize compass compounds (e.g. Vermont "Chittenden South East" vs "Chittenden Southeast").
  x = x
    .replace(/\bsouth\s+east\b/g, 'southeast')
    .replace(/\bsouth\s+west\b/g, 'southwest')
    .replace(/\bnorth\s+east\b/g, 'northeast')
    .replace(/\bnorth\s+west\b/g, 'northwest');

  // Normalize punctuation and conjunctions ("Berkshire-Hampden-Franklin-Hampshire" vs "Berkshire, Hampden, Franklin and Hampshire").
  x = x.replace(/&/g, ' and ');
  x = x.replace(/[,/-]+/g, ' ');
  x = x.replace(/\band\b/g, ' ');

  // Normalize ordinals ("1st Suffolk" vs "First Suffolk").
  x = x.replace(/\b(\d+(?:st|nd|rd|th))\b/g, (_, ord) => ORDINALS[ord] ?? ord);

  // Strip leading zeros on numeric district tokens ("01" -> "1", "Belknap 09" -> "belknap 9").
  x = x.replace(/\b0+(\d+[a-z]?)\b/g, '$1');

  return x.replace(/\s+/g, ' ').trim();
}

function enrichRowWithOffices(row, offices) {
  if (!offices?.length) return row;
  const capitol = offices.find((o) => /capitol/i.test(o.classification ?? ''));
  const district = offices.find((o) => /district/i.test(o.classification ?? ''));
  const fallback = offices.find((o) => o.voice || o.address);
  return {
    ...row,
    capitol_voice: cleanText(row.capitol_voice) || cleanText(capitol?.voice) || '',
    district_voice: cleanText(row.district_voice) || cleanText(district?.voice) || cleanText(fallback?.voice) || '',
    capitol_address: cleanText(row.capitol_address) || cleanText(capitol?.address) || '',
    district_address: cleanText(row.district_address) || cleanText(district?.address) || cleanText(fallback?.address) || '',
  };
}

/**
 * Parse an Open States `people/current/<st>.csv` text into a sharded state directory
 * keyed by normalized district key per chamber. Optionally merges capitol/district
 * office phone and address details from an `officesById` Map parsed from `openstates/people`.
 */
export function parseStateOfficialsCsv(csvText, officesById) {
  const rows = parseCsv(csvText);
  const upper = {};
  const lower = {};
  let count = 0;

  for (const rawRow of rows) {
    const id = cleanText(rawRow.id);
    const row = officesById?.has(id) ? enrichRowWithOffices(rawRow, officesById.get(id)) : rawRow;
    const name = cleanText(row.name);
    const rawChamber = cleanText(row.current_chamber).toLowerCase();
    const rawDistrict = cleanText(row.current_district);
    if (!name || !rawDistrict) continue;

    // Unicameral legislatures (NE, DC) use `legislature` in Open States and `sldu` in Census.
    const chamber = rawChamber === 'legislature' ? 'upper' : rawChamber;
    if (chamber !== 'upper' && chamber !== 'lower') continue;

    const key = normalizeDistrictKey(rawDistrict);
    if (!key) continue;

    const official = {
      name,
      district: rawDistrict,
    };
    const party = normalizeParty(row.current_party);
    if (party) official.party = party;
    const phone = pickPhone(row);
    if (phone) official.phone = phone;
    const email = pickEmail(row);
    if (email) official.email = email;
    const website = pickOfficialWebsite(row.links);
    if (website) official.website = website;
    const office = pickOffice(row);
    if (office) official.office = office;

    const bucket = chamber === 'upper' ? upper : lower;
    (bucket[key] ??= []).push(official);
    count++;
  }

  for (const bucket of [upper, lower]) {
    for (const members of Object.values(bucket)) {
      members.sort((a, b) => a.name.localeCompare(b.name, 'en'));
    }
  }

  return { upper, lower, count };
}

/**
 * Match a Census SLD district label against a parsed state directory.
 * Falls back to sub-seats (`7a`, `7b`, `7c`) for purely numeric districts when
 * no direct key exists (e.g. Idaho House seats A and B sharing one Census boundary).
 */
export function matchStateDistrict(stateDir, chamber, censusDistrictLabel) {
  const chamberMap = stateDir?.[chamber];
  if (!chamberMap) return [];
  const key = normalizeDistrictKey(censusDistrictLabel);
  if (!key) return [];
  if (chamberMap[key]?.length) return chamberMap[key];

  if (/^\d+$/.test(key)) {
    const seats = ['a', 'b', 'c'].flatMap((suffix) => chamberMap[`${key}${suffix}`] ?? []);
    if (seats.length) return seats;
  }
  return [];
}

/**
 * Extract exact congressional and state legislative districts from a U.S. Census
 * Bureau Geocoder `geographies` response payload.
 */
export function parseCensusGeographies(payload) {
  const match = payload?.result?.addressMatches?.[0];
  if (!match) return null;
  const geos = match.geographies ?? {};
  const keys = Object.keys(geos);

  const cdKey = keys.find((k) => /Congressional Districts/i.test(k));
  const upKey = keys.find((k) => /State Legislative Districts\s*-\s*Upper/i.test(k));
  const loKey = keys.find((k) => /State Legislative Districts\s*-\s*Lower/i.test(k));

  const cdRec = cdKey ? geos[cdKey]?.[0] : undefined;
  const upRec = upKey ? geos[upKey]?.[0] : undefined;
  const loRec = loKey ? geos[loKey]?.[0] : undefined;

  const stateFips = geos.States?.[0]?.STATE ?? cdRec?.STATE ?? upRec?.STATE ?? loRec?.STATE ?? cdRec?.GEOID?.slice(0, 2);
  const state = geos.States?.[0]?.STUSAB ?? (stateFips ? FIPS_TO_STATE[stateFips] : undefined);
  if (!state) return null;

  let cd = null;
  if (cdRec?.GEOID && cdRec.GEOID.length >= 4) {
    let dist = cdRec.GEOID.slice(2);
    if (dist === '98' || dist === 'ZZ') dist = '00';
    cd = `${state}${dist}`;
  }

  const upper = upRec?.NAME && !/not defined/i.test(upRec.NAME) ? cleanText(upRec.NAME) : null;
  const lower = loRec?.NAME && !/not defined/i.test(loRec.NAME) ? cleanText(loRec.NAME) : null;

  return {
    matchedAddress: cleanText(match.matchedAddress),
    state,
    cd,
    upper,
    lower,
  };
}

/** Format a human-readable role line for a state legislator card. */
export function formatStateRole(stateCode, stateName, chamber, censusLabel, officialDistrict) {
  const st = String(stateCode ?? '').toUpperCase();
  const label = cleanText(censusLabel);
  const dist = cleanText(officialDistrict);

  if (st === 'DC') {
    return `DC Councilmember, ${dist || label}`;
  }

  let title;
  if (chamber === 'upper') {
    title = 'State Senator';
  } else if (ASSEMBLY_STATES.has(st)) {
    title = 'State Assemblymember';
  } else if (DELEGATE_STATES.has(st)) {
    title = 'State Delegate';
  } else {
    title = 'State Representative';
  }

  // Numeric or alphanumeric-code districts (e.g. "40", "7A", "37B", "A") read cleanest as "<State> District <X>".
  if (dist && /^(?:\d+[A-Z]?|[A-Z])$/i.test(dist)) {
    return `${title}, ${stateName} District ${dist}`;
  }
  // Named districts (MA, NH, VT) already identify the area cleanly.
  if (dist) {
    return `${title}, ${dist}`;
  }
  return `${title}, ${label}`;
}

/** Chamber subheading label for a state's upper or lower house. */
export function formatChamberHeading(stateCode, chamber) {
  const st = String(stateCode ?? '').toUpperCase();
  if (st === 'DC') return 'Council of the District of Columbia';
  if (st === 'NE') return 'Nebraska Legislature (Unicameral)';
  if (chamber === 'upper') return 'State Senate';
  if (ASSEMBLY_STATES.has(st)) return 'State Assembly';
  if (DELEGATE_STATES.has(st)) return 'House of Delegates';
  return 'State House';
}
