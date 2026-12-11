import { TILE } from '../../data/legislatures';
import './StateMap.css';

interface Props {
  counts: Record<string, { total: number; law: number; active: number }>;
  names: Record<string, string>;
  current?: string;
}

/** Tile-grid map of the states. Each tile links to that state's tracker page. */
export default function StateMap({ counts, names, current }: Props) {
  const entries = Object.entries(TILE);
  return (
    <div className="smap">
      <ul className="smap__grid" role="list" aria-label="Tracked AI legislation by state">
        {entries.map(([st, [x, y]]) => {
          const c = counts[st];
          const level = !c ? 'none' : c.law > 0 ? 'law' : 'active';
          return (
            <li key={st} style={{ gridColumn: x + 1, gridRow: y + 1 }}>
              <a
                href={`/policy-tracker/state/${st.toLowerCase()}/`}
                className={`smap__tile smap__tile--${level} ${current === st ? 'is-current' : ''}`}
                aria-label={`${names[st]}: ${c ? `${c.total} tracked item${c.total === 1 ? '' : 's'}` : 'no tracked items yet'}`}
                aria-current={current === st ? 'page' : undefined}
              >
                <span className="smap__st">{st}</span>
                {c && <span className="smap__n">{c.total}</span>}
              </a>
            </li>
          );
        })}
      </ul>
      <ul className="smap__legend" role="list">
        <li>
          <span className="sw sw--law" /> Has enacted AI law we track
        </li>
        <li>
          <span className="sw sw--active" /> Tracked bills, none enacted
        </li>
        <li>
          <span className="sw sw--none" /> Nothing tracked yet
        </li>
      </ul>
      {/* Map tiles are small on phones: a plain list is easier to tap. */}
      <label className="smap__pick">
        <span>Or choose a state</span>
        <select
          value={current ?? ''}
          onChange={(e) => {
            if (e.target.value) window.location.href = `/policy-tracker/state/${e.target.value.toLowerCase()}/`;
          }}
        >
          <option value="">Select a state…</option>
          {entries
            .map(([st]) => st)
            .sort((a, b) => names[a].localeCompare(names[b]))
            .map((st) => (
              <option key={st} value={st}>
                {names[st]}
                {counts[st] ? ` (${counts[st].total} tracked)` : ''}
              </option>
            ))}
        </select>
      </label>
    </div>
  );
}
