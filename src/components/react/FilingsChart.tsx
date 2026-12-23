import { useState } from 'react';

interface Q {
  year: number;
  period: string;
  filings: number;
  partial?: boolean;
}

/**
 * Column chart: LDA filings mentioning AI, per quarter. One series, so no
 * legend; the latest complete quarter is direct-labeled; the in-progress
 * quarter is drawn as an outline and named "partial".
 */
export default function FilingsChart({ quarters }: { quarters: Q[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 720;
  const H = 280;
  const m = { t: 24, r: 12, b: 44, l: 48 };
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  const max = Math.max(...quarters.map((q) => q.filings));
  const step = max > 1000 ? 500 : max > 400 ? 200 : 100;
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  const band = iw / quarters.length;
  const bw = Math.min(24, band - 8);
  const y = (v: number) => m.t + ih - (v / top) * ih;
  const lastComplete = quarters.map((q, i) => (!q.partial ? i : -1)).filter((i) => i >= 0).pop() ?? -1;

  return (
    <figure className="fchart">
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`Quarterly federal lobbying filings mentioning artificial intelligence, ${quarters[0].year} to ${quarters.at(-1)!.year}`}>
        <defs>
          <pattern id="fc-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke="#1f5fff" strokeWidth="1.5" opacity="0.5" />
          </pattern>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} stroke="#e3dccb" strokeWidth="1" />
            <text x={m.l - 8} y={y(t)} textAnchor="end" dominantBaseline="middle" className="fchart__tick">
              {t.toLocaleString()}
            </text>
          </g>
        ))}
        {quarters.map((q, i) => {
          const cx = m.l + band * i + band / 2;
          const h = Math.max(0, y(0) - y(q.filings));
          const x = cx - bw / 2;
          const r = Math.min(4, h);
          const d = `M${x},${y(0)} V${y(0) - h + r} Q${x},${y(0) - h} ${x + r},${y(0) - h} H${x + bw - r} Q${x + bw},${y(0) - h} ${x + bw},${y(0) - h + r} V${y(0)} Z`;
          return (
            <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} role="img" aria-label={`${q.year} ${q.period}: ${q.filings.toLocaleString()} filings${q.partial ? ' (quarter in progress)' : ''}`}>
              <rect x={cx - band / 2} y={m.t} width={band} height={ih} fill="transparent" />
              <path d={d} fill={q.partial ? 'url(#fc-hatch)' : hover === i ? '#1749cc' : '#1f5fff'} stroke={q.partial ? '#1f5fff' : 'none'} strokeWidth={q.partial ? 1.5 : 0} />
              {(i === lastComplete || q.partial) && (
                <text x={cx} y={y(q.filings) - 8} textAnchor="middle" className="fchart__val">
                  {q.partial ? 'partial' : q.filings.toLocaleString()}
                </text>
              )}
              <text x={cx} y={H - m.b + 18} textAnchor="middle" className="fchart__x">
                {q.period}
              </text>
              {q.period === 'Q1' && (
                <text x={cx} y={H - m.b + 34} textAnchor="middle" className="fchart__yr">
                  {q.year}
                </text>
              )}
            </g>
          );
        })}
        <line x1={m.l} x2={W - m.r} y1={y(0)} y2={y(0)} stroke="#cfc6b1" strokeWidth="1" />
      </svg>
      {hover !== null && (
        <div className="fchart__tip" style={{ left: `${((m.l + band * hover + band / 2) / W) * 100}%` }} role="status">
          <strong>
            {quarters[hover].year} {quarters[hover].period}
          </strong>
          <span>{quarters[hover].filings.toLocaleString()} filings</span>
          {quarters[hover].partial && <em>Quarter in progress; reports still arriving</em>}
        </div>
      )}
      <details className="fchart__table">
        <summary>View as table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Quarter</th>
              <th scope="col">Filings mentioning AI</th>
            </tr>
          </thead>
          <tbody>
            {quarters.map((q) => (
              <tr key={`${q.year}${q.period}`}>
                <td>
                  {q.year} {q.period}
                  {q.partial ? ' (partial)' : ''}
                </td>
                <td>{q.filings.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
