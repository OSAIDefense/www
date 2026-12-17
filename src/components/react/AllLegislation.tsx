import { useEffect, useMemo, useState } from 'react';
import Icon from './Icon';
import './AllLegislation.css';

interface FeedItem {
  id: string;
  j: string;
  chamber: string | null;
  kind: string;
  number: string;
  session?: string;
  title: string;
  sponsor: string | null;
  introduced: string | null;
  stage: string;
  latest: { date: string | null; text: string };
  url: string;
  source: string;
  curatedId?: string;
}
interface Feed {
  generatedAt: string;
  method: string;
  sources: { label: string; url: string }[];
  items: FeedItem[];
  pending?: boolean;
  complete?: boolean;
}

const STAGE: Record<string, { label: string; tone: string; order: number }> = {
  introduced: { label: 'Introduced', tone: 'blue', order: 1 },
  'in-committee': { label: 'In committee', tone: 'blue', order: 2 },
  reported: { label: 'Reported from committee', tone: 'blue', order: 3 },
  'passed-one': { label: 'Passed one chamber', tone: 'blue', order: 4 },
  'passed-both': { label: 'Passed both chambers', tone: 'blue', order: 5 },
  enacted: { label: 'Enacted', tone: 'law', order: 6 },
  vetoed: { label: 'Vetoed', tone: 'dead', order: 0 },
  failed: { label: 'Failed', tone: 'dead', order: 0 },
};

const PAGE = 40;

/**
 * Every AI-related bill we can find, federal and state, from official data
 * feeds. Facts only; reviewed entries link to their curated tracker page.
 */
export default function AllLegislation({ stateNames, curated }: { stateNames: Record<string, string>; curated: Record<string, string> }) {
  const [fed, setFed] = useState<Feed | null>(null);
  const [st, setSt] = useState<Feed | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [q, setQ] = useState('');
  const [juris, setJuris] = useState('all');
  const [chamber, setChamber] = useState('all');
  const [stage, setStage] = useState('all');
  const [kind, setKind] = useState('bill');
  const [sort, setSort] = useState<'latest' | 'introduced' | 'progress'>('latest');
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    const load = (f: string) =>
      fetch(`/data/feed/${f}.json`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
    Promise.all([load('federal'), load('states')]).then(([a, b]) => {
      setFed(a);
      // A pending feed means state data isn't connected yet: treat it as missing.
      setSt(b && !b.pending ? b : null);
      setLoaded(true);
      const p = new URLSearchParams(location.search);
      if (p.get('j')) setJuris(p.get('j')!);
      if (p.get('q')) setQ(p.get('q')!);
    });
  }, []);

  const all = useMemo(() => {
    const items = [...(fed?.items ?? []), ...(st?.items ?? [])];
    return items.map((i) => ({ ...i, curatedId: curated[i.number.replace(/\s+/g, '').toUpperCase() + '|' + i.j] }));
  }, [fed, st, curated]);

  const jurisdictions = useMemo(() => {
    const s = new Set(all.map((i) => i.j));
    return [...s].filter((x) => x !== 'federal').sort((a, b) => (stateNames[a] ?? a).localeCompare(stateNames[b] ?? b));
  }, [all, stateNames]);

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    const list = all.filter(
      (i) =>
        (juris === 'all' || (juris === 'states' ? i.j !== 'federal' : i.j === juris)) &&
        (chamber === 'all' || i.chamber === chamber) &&
        (stage === 'all' ||
          (stage === 'active' ? !['enacted', 'vetoed', 'failed'].includes(i.stage) : stage === 'moving' ? STAGE[i.stage]?.order >= 3 && i.stage !== 'enacted' : i.stage === stage)) &&
        (kind === 'all' || i.kind === kind) &&
        (!n || `${i.title} ${i.number} ${i.sponsor ?? ''} ${stateNames[i.j] ?? ''}`.toLowerCase().includes(n)),
    );
    const key = (i: FeedItem) => (sort === 'introduced' ? i.introduced ?? '' : sort === 'progress' ? String(STAGE[i.stage]?.order ?? 0) + (i.latest.date ?? '') : i.latest.date ?? '');
    return list.sort((a, b) => key(b).localeCompare(key(a)));
  }, [all, q, juris, chamber, stage, kind, sort, stateNames]);

  useEffect(() => setShown(PAGE), [q, juris, chamber, stage, kind, sort]);

  const stats = useMemo(
    () => ({
      total: all.filter((i) => i.kind === 'bill').length,
      fed: all.filter((i) => i.j === 'federal' && i.kind === 'bill').length,
      states: new Set(all.filter((i) => i.j !== 'federal').map((i) => i.j)).size,
      enacted: all.filter((i) => i.stage === 'enacted').length,
      moving: all.filter((i) => ['reported', 'passed-one', 'passed-both'].includes(i.stage)).length,
    }),
    [all],
  );

  if (!loaded) return <p className="al__loading">Loading every AI bill we track…</p>;
  if (!fed && !st)
    return (
      <div className="notice notice--amber">
        <p>
          <strong>The full legislative feed hasn’t been built yet.</strong> It is generated from official data on each deploy. Meanwhile, see our{' '}
          <a href="/policy-tracker/">reviewed policy tracker</a>.
        </p>
      </div>
    );

  return (
    <div className="al">
      <dl className="al__stats">
        <div>
          <dt>AI bills found</dt>
          <dd>{stats.total.toLocaleString()}</dd>
        </div>
        <div>
          <dt>In Congress</dt>
          <dd>{stats.fed.toLocaleString()}</dd>
        </div>
        <div>
          <dt>States with AI bills</dt>
          <dd>{st ? stats.states : 'Soon'}</dd>
        </div>
        <div>
          <dt>Moving (reported or passed a chamber)</dt>
          <dd>{stats.moving}</dd>
        </div>
        <div>
          <dt>Enacted</dt>
          <dd>{stats.enacted}</dd>
        </div>
      </dl>

      {!st && (
        <div className="notice notice--blue al__note">
          <p>
            <strong>State bills are being connected.</strong> This feed currently covers Congress. State legislation from all 50 legislatures will appear
            here once our state data source is switched on. Our <a href="/policy-tracker/state/">reviewed state tracker</a> is live now.
          </p>
        </div>
      )}

      {st?.complete === false && (
        <div className="notice notice--blue al__note">
          <p>
            <strong>State bills are still loading in.</strong> We are collecting them from all 50 legislatures, so some are missing for now. Our{' '}
            <a href="/policy-tracker/state/">reviewed state tracker</a> covers the most important ones.
          </p>
        </div>
      )}

      <div className="al__filters">
        <label className="al__search">
          <span className="visually-hidden">Search</span>
          <Icon name="doc" size={18} />
          <input type="search" placeholder="Search titles, bill numbers, sponsors, states" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select value={juris} onChange={(e) => setJuris(e.target.value)} aria-label="Jurisdiction">
          <option value="all">Federal + all states</option>
          <option value="federal">Congress only</option>
          {st && <option value="states">All states</option>}
          {jurisdictions.map((j) => (
            <option key={j} value={j}>
              {stateNames[j] ?? j}
            </option>
          ))}
        </select>
        <select value={chamber} onChange={(e) => setChamber(e.target.value)} aria-label="Chamber">
          <option value="all">Both chambers</option>
          <option value="House">House / Assembly</option>
          <option value="Senate">Senate</option>
        </select>
        <select value={stage} onChange={(e) => setStage(e.target.value)} aria-label="Status">
          <option value="all">Any status</option>
          <option value="active">Still active</option>
          <option value="moving">Moving (past committee)</option>
          <option value="enacted">Enacted</option>
          <option value="vetoed">Vetoed</option>
          <option value="failed">Failed</option>
        </select>
        <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type">
          <option value="bill">Bills</option>
          <option value="resolution">Resolutions</option>
          <option value="all">Bills + resolutions</option>
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort">
          <option value="latest">Latest action</option>
          <option value="introduced">Newest introduced</option>
          <option value="progress">Furthest along</option>
        </select>
      </div>

      <p className="al__count" aria-live="polite">
        Showing {Math.min(shown, filtered.length).toLocaleString()} of {filtered.length.toLocaleString()}
      </p>

      <div className="al__table" role="table" aria-label="AI legislation">
        <div className="al__row al__row--head" role="row">
          <span role="columnheader">Bill</span>
          <span role="columnheader">Title &amp; sponsor</span>
          <span role="columnheader">Status</span>
          <span role="columnheader">Latest action</span>
        </div>
        {filtered.slice(0, shown).map((i) => {
          const sInfo = STAGE[i.stage] ?? { label: i.stage, tone: 'blue', order: 0 };
          return (
            <div className="al__row" role="row" key={i.id}>
              <span role="cell" className="al__bill">
                <span className={`al__j ${i.j === 'federal' ? 'is-fed' : ''}`}>{i.j === 'federal' ? 'US' : i.j}</span>
                <a href={/^https?:/.test(i.url) ? i.url : i.source} target="_blank" rel="noopener" className="al__num">
                  {i.number}
                </a>
                {i.chamber && <span className="al__ch">{i.chamber}</span>}
              </span>
              <span role="cell" className="al__title">
                <span className="al__t">{i.title}</span>
                {i.sponsor && <span className="al__sp">{i.sponsor}</span>}
                {i.curatedId && (
                  <a className="al__cur" href={`/policy-tracker/${i.curatedId}/`}>
                    <Icon name="check" size={13} /> Reviewed by OSAI Defense
                  </a>
                )}
              </span>
              <span role="cell">
                <span className={`al__stage al__stage--${sInfo.tone}`}>{sInfo.label}</span>
              </span>
              <span role="cell" className="al__latest">
                {i.latest.date && <strong>{new Date(i.latest.date + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}</strong>}
                <span>{i.latest.text}</span>
              </span>
            </div>
          );
        })}
      </div>
      {shown < filtered.length && (
        <div className="al__more">
          <button type="button" className="btn btn--ghost" onClick={() => setShown(shown + PAGE * 2)}>
            Show more
          </button>
        </div>
      )}

      <details className="al__method">
        <summary>How this feed is built</summary>
        {[fed, st].filter(Boolean).map((f) => (
          <div key={f!.method}>
            <p>
              {f!.method} Updated {new Date(f!.generatedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}.
            </p>
            <ul>
              {f!.sources.map((s) => (
                <li key={s.url}>
                  <a href={s.url} target="_blank" rel="noopener">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <p>
          Entries are collected automatically and are not reviewed or endorsed. A bill’s appearance here says nothing about OSAI Defense’s position. Statuses
          are derived from official action text and may lag. Always confirm with the official record.
        </p>
      </details>
    </div>
  );
}
