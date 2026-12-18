import { useEffect, useRef, useState, type FormEvent } from 'react';
import Icon from './Icon';
import { track } from '../../lib/forms';
import { geocodeStreetAddress } from '../../lib/census-geocoder';
import {
  formatChamberHeading,
  formatStateRole,
  matchStateDistrict,
  type Chamber,
  type StateDirectory,
  type StateOfficial,
} from '../../../scripts/lib/state-officials.mjs';
import './RepLookup.css';

interface Senator {
  name: string;
  party: string;
  state: string;
  phone: string;
  office: string;
  website: string;
  contactForm: string | null;
  class: string;
}
interface HouseSeat {
  name?: string;
  party?: string;
  stateDistrict: string;
  district?: string;
  phone?: string;
  office?: string | null;
  website?: string;
  vacant?: boolean;
}
interface ZipEntry {
  cd?: [string, number][];
  u?: [string, number, string][];
  l?: [string, number, string][];
}
interface Meta {
  fetchedAt: string;
  sources: { label: string; url: string }[];
}

interface Props {
  stateNames: Record<string, string>;
  legislatures: Record<string, { name: string; url: string }>;
  /** Optional campaign context: shows the script beside each official. */
  campaign?: { title: string; phoneScript: string; emailSubject: string; emailBody: string };
  /**
   * Optional: show only the lawmakers who vote on one bill. 'federal' shows the
   * U.S. House and Senate; { state: 'CO' } shows that state's legislators.
   */
  scope?: 'federal' | { state: string };
  /** Base URL of the forms Worker (hosts `POST /geocode`). When unset, street-address narrowing is hidden. */
  formsEndpoint?: string;
}

const PARTY: Record<string, string> = { R: 'Republican', D: 'Democrat', I: 'Independent', ID: 'Independent' };

type MatchedStateOfficial = {
  official: StateOfficial;
  districtLabel: string;
  share: number;
};

type StateGroupResult = {
  state: string;
  upper: [string, number, string][];
  lower: [string, number, string][];
  upperMatched: MatchedStateOfficial[];
  lowerMatched: MatchedStateOfficial[];
  unmatched: [string, number, Chamber][];
};

type Result = {
  zip: string;
  matchedAddress?: string;
  states: string[];
  house: { seat: HouseSeat; share: number }[];
  senators: Senator[];
  upper: [string, number, string][];
  lower: [string, number, string][];
  stateGroups: StateGroupResult[];
};

function buildStateContact(official: StateOfficial, campaign?: Props['campaign']): string | undefined {
  if (official.email) {
    if (campaign) {
      const params = new URLSearchParams({
        subject: campaign.emailSubject,
        body: campaign.emailBody.replace(/\[Lawmaker\]/g, official.name),
      });
      return `mailto:${official.email}?${params.toString().replace(/\+/g, '%20')}`;
    }
    return `mailto:${official.email}`;
  }
  return official.website;
}

export default function RepLookup({ stateNames, legislatures, campaign, scope, formsEndpoint }: Props) {
  const federalOnly = scope === 'federal';
  const onlyState = typeof scope === 'object' ? scope.state : undefined;
  const [zip, setZip] = useState('');
  const [street, setStreet] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'error' | 'done' | 'nodata'>('idle');
  const [error, setError] = useState('');
  const [addressStatus, setAddressStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [addressError, setAddressError] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const reqSeq = useRef(0);
  const dirs = useRef<{ senate?: Record<string, Senator[]>; house?: Record<string, HouseSeat> }>({});
  const stateDirs = useRef<Record<string, StateDirectory | null>>({});

  useEffect(() => {
    fetch('/data/officials/meta.json')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setMeta)
      .catch(() => setStatus('nodata'));
    const p = new URLSearchParams(location.search).get('zip');
    if (p && /^\d{5}$/.test(p)) {
      setZip(p);
      void lookup(p);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadDirs() {
    if (!dirs.current.senate) {
      const [s, h] = await Promise.all([
        fetch('/data/officials/senate.json').then((r) => r.json()),
        fetch('/data/officials/house.json').then((r) => r.json()),
      ]);
      dirs.current = { senate: s, house: h };
    }
    return dirs.current as { senate: Record<string, Senator[]>; house: Record<string, HouseSeat> };
  }

  async function loadStateDirs(states: string[]) {
    const missing = states.filter((st) => !(st in stateDirs.current));
    await Promise.all(
      missing.map(async (st) => {
        try {
          const r = await fetch(`/data/officials/state/${st.toLowerCase()}.json`);
          if (r.ok) stateDirs.current[st] = (await r.json()) as StateDirectory;
          else if (r.status === 404) stateDirs.current[st] = null;
        } catch {
          // Keep uncached so a later lookup can retry; UI falls back to the district list.
        }
      }),
    );
    return stateDirs.current;
  }

  async function assembleResult(
    z: string,
    cds: [string, number][],
    upper: [string, number, string][],
    lower: [string, number, string][],
    d: { senate: Record<string, Senator[]>; house: Record<string, HouseSeat> },
    matchedAddress?: string,
  ): Promise<Result> {
    const states = Array.from(new Set([...cds.map(([k]) => k.slice(0, 2)), ...upper.map((u) => u[2]), ...lower.map((l) => l[2])]));
    const loadedStates = await loadStateDirs(states);

    const stateGroups: StateGroupResult[] = states.map((st) => {
      const up = upper.filter((u) => u[2] === st);
      const lo = lower.filter((l) => l[2] === st);
      const stateDir = loadedStates[st] ?? undefined;
      const upperMatched: MatchedStateOfficial[] = [];
      const lowerMatched: MatchedStateOfficial[] = [];
      const unmatched: [string, number, Chamber][] = [];

      for (const [label, share] of up) {
        const hits = matchStateDistrict(stateDir, 'upper', label);
        if (hits.length) {
          for (const official of hits) upperMatched.push({ official, districtLabel: label, share });
        } else {
          unmatched.push([label, share, 'upper']);
        }
      }
      for (const [label, share] of lo) {
        const hits = matchStateDistrict(stateDir, 'lower', label);
        if (hits.length) {
          for (const official of hits) lowerMatched.push({ official, districtLabel: label, share });
        } else {
          unmatched.push([label, share, 'lower']);
        }
      }
      return { state: st, upper: up, lower: lo, upperMatched, lowerMatched, unmatched };
    });

    return {
      zip: z,
      matchedAddress,
      states,
      house: cds.map(([k, share]) => ({ seat: d.house[k] ?? { stateDistrict: k, vacant: true }, share })),
      senators: states.flatMap((s) => d.senate[s] ?? []),
      upper,
      lower,
      stateGroups,
    };
  }

  async function lookup(z: string) {
    const seq = ++reqSeq.current;
    setStatus('loading');
    setError('');
    setStreet('');
    setAddressStatus('idle');
    setAddressError('');
    try {
      const [shard, d] = await Promise.all([
        fetch(`/data/zip/${z.slice(0, 3)}.json`).then((r) => (r.ok ? r.json() : {})),
        loadDirs(),
      ]);
      if (seq !== reqSeq.current) return;

      const entry: ZipEntry | undefined = (shard as Record<string, ZipEntry>)[z];
      if (!entry || (!entry.cd && !entry.u && !entry.l)) {
        setResult(null);
        setStatus('error');
        setError(
          `We couldn’t match ${z} to a district. Some ZIP codes (P.O. boxes and single-building ZIPs) have no Census area. Try a nearby residential ZIP, or use the official House lookup below.`,
        );
        return;
      }
      const cds = (entry.cd ?? []).filter(([, s]) => s >= 0.01);
      const upper = (entry.u ?? []).filter(([, s]) => s >= 0.01);
      const lower = (entry.l ?? []).filter(([, s]) => s >= 0.01);
      const res = await assembleResult(z, cds, upper, lower, d);
      if (seq !== reqSeq.current) return;
      setResult(res);
      setStatus('done');
      track('rep_lookup', { states: res.states.join(',') });
      const url = new URL(location.href);
      url.searchParams.set('zip', z);
      history.replaceState(null, '', url);
      requestAnimationFrame(() => resultsRef.current?.focus());
    } catch {
      if (seq !== reqSeq.current) return;
      setStatus('error');
      setError('The lookup data could not be loaded. Please try again, or use the official directories below.');
    }
  }

  async function narrowByAddress(e: FormEvent) {
    e.preventDefault();
    if (!result || !formsEndpoint) return;
    const trimmed = street.trim();
    if (!trimmed) {
      setAddressStatus('error');
      setAddressError('Enter your street address (for example, 6500 NW Expressway).');
      return;
    }
    const seq = ++reqSeq.current;
    setAddressStatus('loading');
    setAddressError('');
    try {
      const [geo, d] = await Promise.all([geocodeStreetAddress(trimmed, result.zip, formsEndpoint), loadDirs()]);
      if (seq !== reqSeq.current) return;
      if (geo.kind === 'error') {
        setAddressStatus('error');
        setAddressError(geo.message);
        return;
      }
      if (geo.kind === 'not_found') {
        setAddressStatus('error');
        setAddressError(
          'We couldn’t pinpoint that street address in the Census directory. Try adding your city and state (for example, 1600 Farnam St, Omaha, NE).',
        );
        return;
      }
      const { match } = geo;
      const matchedZip = match.matchedAddress.match(/,\s*(\d{5})(?:-\d{4})?$/)?.[1] ?? result.zip;
      const cds: [string, number][] = match.cd ? [[match.cd, 1]] : [];
      const upper: [string, number, string][] = match.upper ? [[match.upper, 1, match.state]] : [];
      const lower: [string, number, string][] = match.lower ? [[match.lower, 1, match.state]] : [];
      const exactRes = await assembleResult(matchedZip, cds, upper, lower, d, match.matchedAddress);
      if (seq !== reqSeq.current) return;
      setResult(exactRes);
      setAddressStatus('idle');
      if (matchedZip !== result.zip) {
        setZip(matchedZip);
        const url = new URL(location.href);
        url.searchParams.set('zip', matchedZip);
        history.replaceState(null, '', url);
      }
      track('rep_lookup', { states: exactRes.states.join(','), exact: '1' });
    } catch {
      if (seq !== reqSeq.current) return;
      setAddressStatus('error');
      setAddressError('The lookup data could not be loaded. Please try again, or use the official tools below.');
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{5}$/.test(zip)) {
      ++reqSeq.current;
      setAddressStatus('idle');
      setAddressError('');
      setStatus('error');
      setError('Enter a five-digit ZIP code.');
      return;
    }
    void lookup(zip);
  }

  const canGeocode = Boolean(formsEndpoint);
  const stateGroups = result ? (onlyState ? result.stateGroups.filter((g) => g.state === onlyState) : result.stateGroups) : [];
  const splitHouse = Boolean(result && !result.matchedAddress && result.house.length > 1);
  const splitAny = Boolean(
    result &&
      !result.matchedAddress &&
      ((!onlyState && result.house.length > 1) || (!federalOnly && stateGroups.some((g) => g.upper.length > 1 || g.lower.length > 1))),
  );

  return (
    <div className="rl">
      <form className="rl__form" onSubmit={onSubmit} role="search" aria-label="Find your representatives by ZIP code">
        <label htmlFor="rl-zip" className="rl__label">
          Your ZIP code
        </label>
        <div className="rl__row">
          <span className="rl__pin" aria-hidden="true">
            <Icon name="pin" size={22} />
          </span>
          <input
            id="rl-zip"
            className="rl__input"
            type="text"
            inputMode="numeric"
            autoComplete="postal-code"
            pattern="[0-9]{5}"
            maxLength={5}
            placeholder="e.g. 43215"
            value={zip}
            onChange={(e) => setZip(e.target.value.replace(/\D/g, '').slice(0, 5))}
            aria-describedby="rl-help"
          />
          <button className="btn rl__btn" type="submit" disabled={status === 'loading' || status === 'nodata'}>
            {status === 'loading' ? 'Looking up…' : 'Find my lawmakers'}
          </button>
        </div>
        <p id="rl-help" className="rl__help">
          We don’t store your ZIP code. ZIP lookups run locally in your browser.
        </p>
      </form>

      {status === 'nodata' && (
        <div className="notice notice--amber rl__msg" role="alert">
          <p>
            <strong>The lookup directory is not available right now.</strong> Use the official tools below to find your lawmakers.
          </p>
        </div>
      )}
      {status === 'error' && (
        <div className="notice notice--red rl__msg" role="alert">
          <p>{error}</p>
        </div>
      )}

      {result && status === 'done' && (
        <div className="rl__results" ref={resultsRef} tabIndex={-1} aria-live="polite">
          <h2 className="rl__h">
            Your lawmakers for <span>{result.zip}</span>
          </h2>
          {result.matchedAddress && (
            <div className="notice notice--blue rl__exact">
              <p>
                <strong>Exact districts matched</strong> for {result.matchedAddress}.
              </p>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => void lookup(result.zip)}
              >
                Show all districts in {result.zip}
              </button>
            </div>
          )}
          {splitAny && (
            <div className="notice notice--blue rl__split">
              <p>
                <strong>Your ZIP code crosses district lines.</strong> We show every district that overlaps it, with the share of the ZIP’s land
                area in each.
                {canGeocode && ' Add your street address below to pinpoint your exact U.S. House and state legislative districts.'}
              </p>
              {canGeocode && (
                <>
                  <form className="rl__narrow" onSubmit={narrowByAddress}>
                    <label htmlFor="rl-narrow-street" className="visually-hidden">
                      Street address in {result.zip}
                    </label>
                    <input
                      id="rl-narrow-street"
                      className="rl__narrow-input"
                      type="text"
                      autoComplete="street-address"
                      maxLength={200}
                      placeholder="e.g. 6500 NW Expressway"
                      value={street}
                      onChange={(e) => setStreet(e.target.value)}
                      aria-describedby="rl-narrow-note"
                    />
                    <button className="btn btn--sm rl__narrow-btn" type="submit" disabled={addressStatus === 'loading'}>
                      {addressStatus === 'loading' ? 'Checking address…' : 'Pinpoint my districts'}
                    </button>
                  </form>
                  <p id="rl-narrow-note" className="rl__narrow-note">
                    Optional: your street address is relayed to the U.S. Census Bureau Geocoder and is never logged or stored by us.
                  </p>
                  {addressStatus === 'error' && addressError && (
                    <p className="rl__narrow-err" role="alert">
                      {addressError}
                    </p>
                  )}
                </>
              )}
            </div>
          )}

          {!onlyState && (<>
          <section className="rl__group" aria-labelledby="rl-house">
            <h3 id="rl-house">
              <Icon name="capitol" size={20} /> U.S. House of Representatives
            </h3>
            {result.house.length ? (
              <div className="rl__cards">
                {result.house.map(({ seat, share }) => (
                  <OfficialCard
                    key={seat.stateDistrict}
                    role={`U.S. Representative, ${stateNames[seat.stateDistrict.slice(0, 2)] ?? seat.stateDistrict.slice(0, 2)} ${
                      seat.stateDistrict.endsWith('00') ? 'At-Large' : `District ${Number(seat.stateDistrict.slice(2))}`
                    }`}
                    name={seat.vacant ? 'Vacant seat' : seat.name!}
                    party={seat.party}
                    phone={seat.phone}
                    office={seat.office ?? undefined}
                    website={seat.website}
                    contact={seat.website}
                    share={splitHouse ? share : undefined}
                    vacant={seat.vacant}
                    campaign={campaign}
                  />
                ))}
              </div>
            ) : (
              <p className="muted">No U.S. House district was matched for this location. Use House.gov below to confirm.</p>
            )}
          </section>

          <section className="rl__group" aria-labelledby="rl-senate">
            <h3 id="rl-senate">
              <Icon name="capitol" size={20} /> U.S. Senate
            </h3>
            {result.senators.length ? (
              <div className="rl__cards">
                {result.senators.map((s) => (
                  <OfficialCard
                    key={s.name}
                    role={`U.S. Senator, ${stateNames[s.state]}`}
                    name={s.name}
                    party={s.party}
                    phone={s.phone}
                    office={s.office}
                    website={s.website}
                    contact={s.contactForm ?? s.website}
                    campaign={campaign}
                  />
                ))}
              </div>
            ) : (
              <p className="muted">
                {result.states.some((s) => ['DC', 'PR', 'GU', 'VI', 'AS', 'MP'].includes(s))
                  ? 'Residents of the District of Columbia and U.S. territories are not represented by voting U.S. senators.'
                  : 'No senators found for this area.'}
              </p>
            )}
          </section>

          </>)}

          {!federalOnly && (
          <section className="rl__group" aria-labelledby="rl-state">
            <h3 id="rl-state">
              <Icon name="pin" size={20} /> Your state legislature
            </h3>
            <p className="rl__note">
              {result.matchedAddress
                ? 'State legislators write state AI laws. These are the lawmakers representing your matched street address.'
                : stateGroups.some((g) => g.upperMatched.length > 0 || g.lowerMatched.length > 0)
                  ? splitAny && canGeocode
                    ? 'State legislators write state AI laws. Add your street address above to pinpoint your exact districts.'
                    : 'State legislators write state AI laws. Contact your state lawmakers directly below.'
                  : 'State legislators write state AI laws. Here are your districts; look up who represents each one on your legislature’s official site.'}
            </p>
            <div className="rl__stategroups">
              {stateGroups.map((group) => {
                const st = group.state;
                const stName = stateNames[st] ?? st;
                const leg = legislatures[st];
                const hasMatched = group.upperMatched.length > 0 || group.lowerMatched.length > 0;
                const splitUpper = group.upper.length > 1;
                const splitLower = group.lower.length > 1;

                if (!hasMatched) {
                  return (
                    <div className="rl__state" key={st}>
                      <div className="rl__statecard">
                        <p className="rl__statename">{stName}</p>
                        <ul role="list">
                          {group.upper.map(([n, s]) => (
                            <li key={`u-${n}`}>
                              <span>{n}</span>
                              {splitUpper && <span className="rl__share">{Math.round(s * 100)}%</span>}
                            </li>
                          ))}
                          {group.lower.map(([n, s]) => (
                            <li key={`l-${n}`}>
                              <span>{n}</span>
                              {splitLower && <span className="rl__share">{Math.round(s * 100)}%</span>}
                            </li>
                          ))}
                        </ul>
                        {st === 'NE' && <p className="rl__small">Nebraska has a one-house (unicameral) legislature.</p>}
                        {leg && (
                          <a className="btn btn--ghost btn--sm" href={leg.url} target="_blank" rel="noopener">
                            {leg.name} <Icon name="external" size={14} />
                          </a>
                        )}
                        <a className="rl__trk" href={`/policy-tracker/state/${st.toLowerCase()}/`}>
                          AI bills we track in {stName} →
                        </a>
                      </div>
                    </div>
                  );
                }

                return (
                  <div className="rl__stategroup" key={st}>
                    <div className="rl__statehead">
                      <div>
                        <p className="rl__statename">{stName}</p>
                        {st === 'NE' && <p className="rl__small">Nebraska has a one-house (unicameral) legislature.</p>}
                      </div>
                      <div className="rl__statelinks">
                        {leg && (
                          <a className="btn btn--ghost btn--sm" href={leg.url} target="_blank" rel="noopener">
                            {leg.name} <Icon name="external" size={14} />
                          </a>
                        )}
                        <a className="rl__trk" href={`/policy-tracker/state/${st.toLowerCase()}/`}>
                          AI bills we track in {stName} →
                        </a>
                      </div>
                    </div>

                    {group.upperMatched.length > 0 && (
                      <div className="rl__chamber-block">
                        <p className="rl__chamber">{formatChamberHeading(st, 'upper')}</p>
                        <div className="rl__cards">
                          {group.upperMatched.map(({ official, districtLabel, share }) => (
                            <OfficialCard
                              key={`u-${districtLabel}-${official.district}-${official.name}`}
                              role={formatStateRole(st, stName, 'upper', districtLabel, official.district)}
                              name={official.name}
                              party={official.party}
                              phone={official.phone}
                              office={official.office}
                              website={official.website}
                              contact={buildStateContact(official, campaign)}
                              share={splitUpper ? share : undefined}
                              campaign={campaign}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    {group.lowerMatched.length > 0 && (
                      <div className="rl__chamber-block">
                        <p className="rl__chamber">{formatChamberHeading(st, 'lower')}</p>
                        <div className="rl__cards">
                          {group.lowerMatched.map(({ official, districtLabel, share }) => (
                            <OfficialCard
                              key={`l-${districtLabel}-${official.district}-${official.name}`}
                              role={formatStateRole(st, stName, 'lower', districtLabel, official.district)}
                              name={official.name}
                              party={official.party}
                              phone={official.phone}
                              office={official.office}
                              website={official.website}
                              contact={buildStateContact(official, campaign)}
                              share={splitLower ? share : undefined}
                              campaign={campaign}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    {group.unmatched.length > 0 && (
                      <div className="rl__state">
                        <div className="rl__statecard">
                          <p className="rl__small">
                            No current legislator is listed for {group.unmatched.length === 1 ? 'this overlapping district' : 'these overlapping districts'}.
                            The seat may be vacant; check your legislature’s site to confirm.
                          </p>
                          <ul role="list">
                            {group.unmatched.map(([n, s, ch]) => (
                              <li key={`${ch}-${n}`}>
                                <span>{n}</span>
                                {((ch === 'upper' && splitUpper) || (ch === 'lower' && splitLower)) && (
                                  <span className="rl__share">{Math.round(s * 100)}%</span>
                                )}
                              </li>
                            ))}
                          </ul>
                          {leg && (
                            <a className="btn btn--ghost btn--sm" href={leg.url} target="_blank" rel="noopener">
                              {leg.name} <Icon name="external" size={14} />
                            </a>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {onlyState && !stateGroups.length && (
              <p className="muted">
                Only {stateNames[onlyState] ?? onlyState} legislators vote on this bill, and {result.zip} is outside {stateNames[onlyState] ?? onlyState}.
                If you live there, enter that ZIP code instead.
              </p>
            )}
          </section>
          )}
        </div>
      )}

      <div className="rl__official">
        <p className="rl__official-h">Prefer the official tools?</p>
        <ul role="list">
          <li>
            <a href="https://www.house.gov/representatives/find-your-representative" target="_blank" rel="noopener">
              House.gov: Find your representative <Icon name="external" size={13} />
            </a>
          </li>
          <li>
            <a href="https://www.senate.gov/senators/senators-contact.htm" target="_blank" rel="noopener">
              Senate.gov: Contact your senators <Icon name="external" size={13} />
            </a>
          </li>
          <li>
            <a href="https://www.usa.gov/elected-officials" target="_blank" rel="noopener">
              USA.gov: Find your elected officials <Icon name="external" size={13} />
            </a>
          </li>
        </ul>
        {meta && (
          <details className="rl__sources">
            <summary>Data sources · updated {new Date(meta.fetchedAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</summary>
            <ul>
              {meta.sources.map((s) => (
                <li key={s.url}>
                  <a href={s.url} target="_blank" rel="noopener">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
            <p>
              ZIP codes are matched using Census ZIP Code Tabulation Areas (ZCTAs), which closely approximate but do not exactly match USPS ZIP codes.
              Districts reflect the 119th Congress and 2024 state legislative maps.
            </p>
          </details>
        )}
      </div>
    </div>
  );
}

function OfficialCard(p: {
  role: string;
  name: string;
  party?: string;
  phone?: string;
  office?: string;
  website?: string;
  contact?: string;
  share?: number;
  vacant?: boolean;
  campaign?: Props['campaign'];
}) {
  const [showScript, setShowScript] = useState(false);
  const initials = p.name
    .split(/\s+/)
    .filter((w) => /^[A-Z]/.test(w))
    .map((w) => w[0])
    .slice(0, 2)
    .join('');
  const partyMod = (p.party ?? 'x').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const isMailto = Boolean(p.contact?.startsWith('mailto:'));
  return (
    <article className={`oc ${p.vacant ? 'oc--vacant' : ''} oc--${partyMod}`}>
      <div className="oc__top">
        <div className="oc__avatar" aria-hidden="true">
          {p.vacant ? '' : initials}
        </div>
        <div>
          <p className="oc__role">{p.role}</p>
          <h4 className="oc__name">{p.name}</h4>
          {p.party && <p className="oc__party">{PARTY[p.party] ?? p.party}</p>}
        </div>
        {p.share !== undefined && <span className="oc__share">{Math.round(p.share * 100)}% of ZIP</span>}
      </div>
      {!p.vacant ? (
        <>
          {(p.phone || p.contact || (isMailto && p.website)) && (
            <div className="oc__actions">
              {p.phone && (
                <a className="btn btn--sm" href={`tel:${p.phone.replace(/[^\d]/g, '')}`} onClick={() => track('call_click', { role: p.role })}>
                  <Icon name="phone" size={16} /> Call {p.phone}
                </a>
              )}
              {p.contact && (
                <a
                  className={`btn btn--sm${p.phone ? ' btn--ghost' : ''}`}
                  href={p.contact}
                  target={isMailto ? undefined : '_blank'}
                  rel={isMailto ? undefined : 'noopener'}
                  onClick={() => track('contact_click', { role: p.role })}
                >
                  <Icon name="mail" size={16} /> Write
                </a>
              )}
              {isMailto && p.website && (
                <a
                  className="btn btn--ghost btn--sm"
                  href={p.website}
                  target="_blank"
                  rel="noopener"
                  onClick={() => track('website_click', { role: p.role })}
                >
                  Official page <Icon name="external" size={14} />
                </a>
              )}
            </div>
          )}
          {p.office && <p className="oc__office">{p.office}</p>}
          {p.campaign && (
            <div className="oc__script">
              <button type="button" className="oc__script-toggle" aria-expanded={showScript} onClick={() => setShowScript(!showScript)}>
                {showScript ? 'Hide' : 'Show'} what to say
              </button>
              {showScript && <p className="oc__script-body">{p.campaign.phoneScript.replace(/\[Lawmaker\]/g, p.name)}</p>}
            </div>
          )}
        </>
      ) : (
        <p className="oc__office">This seat is currently vacant according to the Office of the Clerk.</p>
      )}
    </article>
  );
}
