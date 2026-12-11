import { useMemo, useState } from 'react';
import { TOPIC_LABEL, formatDate, type TrackerItem } from '../../lib/legislation';
import './PolicyTracker.css';

type Juris = 'all' | 'federal' | 'state';
type Group = 'all' | 'active' | 'passed' | 'defeated';

interface Props {
  items: TrackerItem[];
  initialJurisdiction?: Juris;
  lockJurisdiction?: boolean;
  compact?: boolean;
  limit?: number;
  initialChamber?: Chamber;
}

type Chamber = 'all' | 'House' | 'Senate' | 'Executive';

export default function PolicyTracker({ items, initialJurisdiction = 'all', lockJurisdiction = false, compact = false, limit, initialChamber = 'all' }: Props) {
  const [juris, setJuris] = useState<Juris>(initialJurisdiction);
  const [group, setGroup] = useState<Group>('all');
  const [topic, setTopic] = useState('all');
  const [q, setQ] = useState('');
  const [chamber, setChamber] = useState<Chamber>(initialChamber);
  const [st, setSt] = useState('all');
  const statesPresent = useMemo(
    () => Array.from(new Map(items.filter((i) => i.jurisdiction !== 'federal').map((i) => [i.jurisdiction, i.jurisdictionLabel])).entries()).sort((a, b) => a[1].localeCompare(b[1])),
    [items],
  );
  const hasFederal = items.some((i) => i.jurisdiction === 'federal');
  const showChamber = hasFederal && juris !== 'state';
  const showStates = statesPresent.length > 1 && juris !== 'federal';

  const topics = useMemo(() => Array.from(new Set(items.flatMap((i) => i.topics))).sort(), [items]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items
      .filter((i) => juris === 'all' || (juris === 'federal' ? i.jurisdiction === 'federal' : i.jurisdiction !== 'federal'))
      .filter((i) => group === 'all' || i.group === group)
      .filter((i) => chamber === 'all' || i.jurisdiction !== 'federal' || i.chamber === chamber)
      .filter((i) => chamber === 'all' || i.jurisdiction === 'federal')
      .filter((i) => st === 'all' || i.jurisdiction === st)
      .filter((i) => topic === 'all' || i.topics.includes(topic))
      .filter(
        (i) =>
          !needle ||
          [i.title, i.number, i.jurisdictionLabel, i.sponsors, i.summary].some((f) => f.toLowerCase().includes(needle)),
      )
      .sort((a, b) => (b.latestAction?.date ?? b.introducedDate ?? '').localeCompare(a.latestAction?.date ?? a.introducedDate ?? ''));
  }, [items, juris, group, topic, q, chamber, st]);

  const shown = limit ? filtered.slice(0, limit) : filtered;
  const count = (g: Group) => items.filter((i) => (juris === 'all' || (juris === 'federal' ? i.jurisdiction === 'federal' : i.jurisdiction !== 'federal')) && (g === 'all' || i.group === g)).length;

  return (
    <div className={`pt ${compact ? 'pt--compact' : ''}`}>
      {!compact && (
        <div className="pt__filters">
          {!lockJurisdiction && (
            <div className="pt__seg" role="group" aria-label="Jurisdiction">
              {(['all', 'federal', 'state'] as Juris[]).map((j) => (
                <button key={j} type="button" aria-pressed={juris === j} onClick={() => setJuris(j)}>
                  {j === 'all' ? 'All' : j === 'federal' ? 'Federal' : 'State'}
                </button>
              ))}
            </div>
          )}
          <div className="pt__seg" role="group" aria-label="Status">
            {(['all', 'active', 'passed', 'defeated'] as Group[]).map((g) => (
              <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)}>
                {g === 'all' ? 'Any status' : g[0].toUpperCase() + g.slice(1)} <span className="pt__count">{count(g)}</span>
              </button>
            ))}
          </div>
          {showChamber && (
            <div className="pt__seg" role="group" aria-label="Congress chamber">
              {(['all', 'House', 'Senate', 'Executive'] as Chamber[]).map((c) => (
                <button key={c} type="button" aria-pressed={chamber === c} onClick={() => setChamber(c)}>
                  {c === 'all' ? 'All branches' : c === 'Executive' ? 'Executive' : c}
                </button>
              ))}
            </div>
          )}
          {showStates && (
            <label className="pt__select">
              <span className="visually-hidden">State</span>
              <select value={st} onChange={(e) => setSt(e.target.value)}>
                <option value="all">All states</option>
                {statesPresent.map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="pt__select">
            <span className="visually-hidden">Topic</span>
            <select value={topic} onChange={(e) => setTopic(e.target.value)}>
              <option value="all">All topics</option>
              {topics.map((t) => (
                <option key={t} value={t}>
                  {TOPIC_LABEL[t] ?? t}
                </option>
              ))}
            </select>
          </label>
          <label className="pt__search">
            <span className="visually-hidden">Search tracked policy</span>
            <input type="search" placeholder="Search bills, sponsors, states…" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
      )}

      <p className="pt__result" aria-live="polite">
        {filtered.length === 0 ? 'No tracked items match these filters.' : `${filtered.length} tracked item${filtered.length === 1 ? '' : 's'}`}
      </p>

      <ul className="pt__list" role="list">
        {shown.map((i) => (
          <li key={i.id}>
            <a className="pt__card" href={`/policy-tracker/${i.id}/`}>
              <div className="pt__meta">
                <span className={`badge ${i.jurisdiction === 'federal' ? 'badge--navy' : ''}`}>{i.jurisdictionLabel}</span>
                {i.chamber && <span className="badge">{i.chamber === 'Executive' ? 'Executive action' : i.chamber}</span>}
                <span className="pt__num">{i.number}</span>
                <span className={`pt__force pt__force--${i.force}`}>
                  {i.force === 'law' ? 'Law' : i.force === 'proposed' ? 'Proposed' : 'Not law'}
                </span>
              </div>
              <h3 className="pt__title">{i.title}</h3>
              {!compact && <p className="pt__summary">{i.summary}</p>}
              <div className="pt__foot">
                <span className={`pt__status pt__status--${i.group}`}>
                  <span className="dot" aria-hidden="true" />
                  {i.statusLabel}
                </span>
                {i.latestAction && (
                  <span className="pt__latest">
                    Latest: {formatDate(i.latestAction.date)}
                  </span>
                )}
                {i.position && <span className="badge badge--blue">OSAI: {i.position}</span>}
              </div>
              {!compact && i.topics.length > 0 && (
                <ul className="pt__topics" aria-label="Topics">
                  {i.topics.map((t) => (
                    <li key={t}>{TOPIC_LABEL[t] ?? t}</li>
                  ))}
                </ul>
              )}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
