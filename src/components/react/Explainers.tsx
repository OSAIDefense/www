import { useState } from 'react';
import type { Explainer, ClaimKind } from '../../data/explainers';
import './Explainers.css';

export const CLAIM_LABEL: Record<ClaimKind, string> = {
  fact: 'Fact',
  research: 'Research finding',
  argument: 'Our argument',
  prediction: 'Prediction',
  hypothetical: 'Hypothetical',
  position: 'OSAI Defense position',
};

/** Accordion of questions with a Plain English / Technical switch. */
export default function Explainers({ items, openFirst = true }: { items: Explainer[]; openFirst?: boolean }) {
  const [depth, setDepth] = useState<'plain' | 'technical'>('plain');
  const [open, setOpen] = useState<string | null>(openFirst ? items[0]?.id ?? null : null);

  return (
    <div className="xp">
      <div className="xp__bar">
        <div className="xp__depth" role="group" aria-label="Explanation depth">
          <button type="button" aria-pressed={depth === 'plain'} onClick={() => setDepth('plain')}>
            Plain English
          </button>
          <button type="button" aria-pressed={depth === 'technical'} onClick={() => setDepth('technical')}>
            + Technical detail
          </button>
        </div>
        <p className="xp__legend">
          Every answer is labeled: <span className="claim claim--fact">Fact</span>
          <span className="claim claim--research">Research</span>
          <span className="claim claim--argument">Argument</span>
          <span className="claim claim--prediction">Prediction</span>
          <span className="claim claim--position">Position</span>
        </p>
      </div>
      <ol className="xp__list" role="list">
        {items.map((it, i) => {
          const isOpen = open === it.id;
          return (
            <li key={it.id} id={it.id} className={`xp__item ${isOpen ? 'is-open' : ''}`}>
              <h3 className="xp__q">
                <button type="button" aria-expanded={isOpen} aria-controls={`${it.id}-panel`} onClick={() => setOpen(isOpen ? null : it.id)}>
                  <span className="xp__n">{String(i + 1).padStart(2, '0')}</span>
                  <span className="xp__qt">
                    {it.q}
                    <span className="xp__short">{it.short}</span>
                  </span>
                  <span className="xp__chev" aria-hidden="true" />
                </button>
              </h3>
              <div className="xp__panel" id={`${it.id}-panel`} hidden={!isOpen}>
                {it.plain.map((p, j) => (
                  <p key={j}>
                    <span className={`claim claim--${p.kind}`}>{CLAIM_LABEL[p.kind]}</span>
                    {p.text}
                  </p>
                ))}
                {depth === 'technical' && it.technical && (
                  <div className="xp__tech">
                    <strong>Technical detail.</strong> {it.technical}
                  </div>
                )}
                {it.sources && it.sources.length > 0 && (
                  <p className="xp__sources">
                    Sources:{' '}
                    {it.sources.map((s, k) => (
                      <span key={s.url}>
                        {k > 0 && '; '}
                        <a href={s.url} rel="noopener" target="_blank">
                          {s.label}
                        </a>
                      </span>
                    ))}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
