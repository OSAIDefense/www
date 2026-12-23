import { TILE } from '../../data/legislatures';
import './StateMap.css';

type Reviewed = Record<string, { total: number; law: number; active: number }>;
type FeedCounts = Record<string, { bills: number; aiLaws: number }>;

interface Props {
  /** Our hand-reviewed records per state. */
  counts: Reviewed;
  /** Bills per state from the legislative feed; null when the feed isn't available. */
  feed?: FeedCounts | null;
  names: Record<string, string>;
  current?: string;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Tile-grid map of the states. Each tile links to that state's tracker page. */
export default function StateMap({ counts, feed = null, names, current }: Props) {
  const entries = Object.entries(TILE);

  const level = (st: string) => {
    if (feed) {
      const f = feed[st];
      return !f || f.bills === 0 ? 'none' : f.aiLaws > 0 ? 'law' : 'active';
    }
    const c = counts[st];
    return !c ? 'none' : c.law > 0 ? 'law' : 'active';
  };

  const label = (st: string) => {
    const rev = counts[st]?.total ?? 0;
    const reviewed = rev ? `; ${plural(rev, 'bill')} reviewed by OSAI Defense` : '';
    if (!feed) return `${names[st]}: ${rev ? `${plural(rev, 'tracked item')}` : 'no tracked items yet'}`;
    const f = feed[st];
    if (!f || f.bills === 0) return `${names[st]}: no bills in the feed${reviewed}`;
    return `${names[st]}: ${plural(f.bills, 'bill')} in the feed, ${f.aiLaws ? `${plural(f.aiLaws, 'AI law')} passed` : 'no enacted bill with AI in its title'}${reviewed}`;
  };

  const option = (st: string) => {
    const rev = counts[st]?.total ? ', reviewed by us' : '';
    if (!feed) return `${names[st]}${counts[st] ? ` (${counts[st].total} tracked)` : ''}`;
    const f = feed[st];
    if (!f || f.bills === 0) return `${names[st]}${rev}`;
    return `${names[st]}: ${plural(f.bills, 'bill')}, ${plural(f.aiLaws, 'AI law')}${rev}`;
  };

  return (
    <div className="smap">
      <ul className="smap__grid" role="list" aria-label={feed ? 'AI bills by state' : 'Tracked AI legislation by state'}>
        {entries.map(([st, [x, y]]) => {
          const n = feed ? feed[st]?.bills ?? 0 : counts[st]?.total ?? 0;
          return (
            <li key={st} style={{ gridColumn: x + 1, gridRow: y + 1 }}>
              <a
                href={`/policy-tracker/state/${st.toLowerCase()}/`}
                className={`smap__tile smap__tile--${level(st)} ${feed && counts[st] ? 'is-reviewed' : ''} ${current === st ? 'is-current' : ''}`}
                aria-current={current === st ? 'page' : undefined}
              >
                <span className="smap__st">{st}</span>
                {/* The link's name starts with the letters on the tile, so "click AK" works for voice control. */}
                <span className="visually-hidden">, {label(st)}</span>
                {n > 0 && (
                  <span className="smap__n" aria-hidden="true">
                    {n}
                  </span>
                )}
              </a>
            </li>
          );
        })}
      </ul>
      {feed ? (
        <ul className="smap__legend" role="list">
          <li>
            <span className="sw sw--law" /> An AI law passed (its title mentions AI, deepfakes or similar)
          </li>
          <li>
            <span className="sw sw--active" /> Bills filed, none with AI in its title became law
          </li>
          <li>
            <span className="sw sw--none" /> No bills in the feed
          </li>
          <li>
            <span className="sw sw--reviewed" /> We have reviewed at least one bill here
          </li>
          <li className="smap__legend-note">Number on a tile: bills in the feed</li>
        </ul>
      ) : (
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
      )}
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
            .sort((a, b) => names[a].localeCompare(names[b], 'en'))
            .map((st) => (
              <option key={st} value={st}>
                {option(st)}
              </option>
            ))}
        </select>
      </label>
    </div>
  );
}
