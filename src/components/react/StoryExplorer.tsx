import { useState } from 'react';
import Icon from './Icon';
import type { Story } from '../../data/stories';
import './StoryExplorer.css';

/**
 * "This affects more than Silicon Valley": a set of illustrative people,
 * each with an Open / Closed toggle showing how the same need plays out.
 */
export default function StoryExplorer({ stories, limit, showFilter = false }: { stories: Story[]; limit?: number; showFilter?: boolean }) {
  const sectors = ['All', ...Array.from(new Set(stories.map((s) => s.sector)))];
  const [sector, setSector] = useState('All');
  const list = stories.filter((s) => sector === 'All' || s.sector === sector).slice(0, limit ?? stories.length);

  return (
    <div className="stories">
      {showFilter && (
        <div className="stories__filter" role="group" aria-label="Filter stories by sector">
          {sectors.map((s) => (
            <button key={s} type="button" aria-pressed={sector === s} onClick={() => setSector(s)}>
              {s}
            </button>
          ))}
        </div>
      )}
      <ul className="stories__grid" role="list">
        {list.map((s) => (
          <li key={s.slug}>
            <StoryCard story={s} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function StoryCard({ story: s }: { story: Story }) {
  const [view, setView] = useState<'open' | 'closed'>('open');
  return (
    <article className="story" id={s.slug} style={{ ['--accent' as string]: s.accent }}>
      <header className="story__head">
        <div className="story__avatar" aria-hidden="true">
          <Icon name={s.glyph} size={30} />
          <span className="story__initial">{s.name[0]}</span>
        </div>
        <div>
          <p className="story__sector">{s.sector}</p>
          <h3 className="story__name">
            {s.name} <span>{s.role.replace(/^The /, 'the ')}</span>
          </h3>
        </div>
      </header>
      <p className="story__setting">{s.setting}</p>
      <ul className="story__wants" aria-label={`What ${s.name} needs`}>
        {s.wants.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
      <div className="story__compare">
        <div className="story__tabs" role="group" aria-label={`Compare outcomes for ${s.name}`}>
          <button type="button" aria-pressed={view === 'open'} onClick={() => setView('open')}>
            <Icon name="open" size={16} /> With open models
          </button>
          <button type="button" aria-pressed={view === 'closed'} onClick={() => setView('closed')}>
            <Icon name="lock" size={16} /> If AI is closed
          </button>
        </div>
        <p className={`story__outcome story__outcome--${view}`} aria-live="polite">
          {view === 'open' ? s.open : s.closed}
        </p>
      </div>
      <p className="story__label">
        <span className="claim claim--hypothetical">Illustrative scenario</span>
        <span>A composite example, not a real person.</span>
      </p>
    </article>
  );
}
