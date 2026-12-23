import { useEffect, useMemo, useState } from 'react';
import './EcosystemVisual.css';

/**
 * Hero illustration: the same set of participants arranged two ways.
 * "Closed": everything routes through three gatekeepers.
 * "Open": thousands of builders connect to each other directly.
 * Deterministic layout so server and client render identically.
 */

type Mode = 'closed' | 'open';

const W = 560;
const H = 480;
const N = 64;

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const LABELS = ['Small business', 'Developer', 'Clinic', 'School', 'Farm', 'Startup', 'Researcher', 'Restaurant'];

export default function EcosystemVisual() {
  const [mode, setMode] = useState<Mode>('open');
  const [auto, setAuto] = useState(true);

  const layout = useMemo(() => {
    const r = rng(7);
    const hubs = [
      { x: W / 2, y: H / 2 - 62 },
      { x: W / 2 - 66, y: H / 2 + 46 },
      { x: W / 2 + 66, y: H / 2 + 46 },
    ];
    const nodes = Array.from({ length: N }, (_, i) => {
      // Open layout: jittered grid-ish spread.
      const cols = 9;
      const gx = (i % cols) + 0.5 + (r() - 0.5) * 0.8;
      const gy = Math.floor(i / cols) + 0.5 + (r() - 0.5) * 0.8;
      const ox = 30 + (gx / cols) * (W - 60);
      const oy = 30 + (gy / Math.ceil(N / cols)) * (H - 60);
      // Closed layout: an outer ring around the hubs.
      const a = (i / N) * Math.PI * 2 + r() * 0.08;
      const rad = 170 + r() * 50;
      const cx = W / 2 + Math.cos(a) * rad;
      const cy = H / 2 + Math.sin(a) * rad * 0.86;
      const hub = i % 3;
      const size = 3 + r() * 3.5;
      const lit = r() > 0.3;
      return { open: { x: ox, y: oy }, closed: { x: cx, y: cy }, hub, size, lit };
    });
    const openEdges: [number, number][] = [];
    nodes.forEach((n, i) => {
      const near = nodes
        .map((m, j) => ({ j, d: Math.hypot(m.open.x - n.open.x, m.open.y - n.open.y) }))
        .filter((m) => m.j !== i)
        .sort((a, b) => a.d - b.d)
        .slice(0, 3);
      near.forEach(({ j }) => i < j && openEdges.push([i, j]));
    });
    return { hubs, nodes, openEdges };
  }, []);

  useEffect(() => {
    if (!auto) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setMode((m) => (m === 'open' ? 'closed' : 'open')), 4200);
    return () => clearInterval(t);
  }, [auto]);

  const choose = (m: Mode) => {
    setAuto(false);
    setMode(m);
  };

  const closed = mode === 'closed';

  return (
    <figure className={`eco eco--${mode}`}>
      <div className="eco__toggle" role="group" aria-label="Compare AI ecosystems">
        <button type="button" aria-pressed={closed} onClick={() => choose('closed')}>
          Closed
        </button>
        <button type="button" aria-pressed={!closed} onClick={() => choose('open')}>
          Open
        </button>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby="eco-title eco-desc">
        <title id="eco-title">{closed ? 'A closed AI ecosystem' : 'An ecosystem with open models'}</title>
        <desc id="eco-desc">
          {closed
            ? 'Sixty-four participants arranged in a ring, each able to reach AI only through one of three central gatekeepers.'
            : 'Sixty-four participants spread across the frame, connected directly to their neighbors with no central gatekeeper.'}
        </desc>
        <defs>
          <radialGradient id="eco-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#1f5fff" stopOpacity="0.35" />
            <stop offset="1" stopColor="#1f5fff" stopOpacity="0" />
          </radialGradient>
        </defs>

        <g className="eco__closed-edges">
          {layout.nodes.map((n, i) => (
            <line key={i} x1={n.closed.x} y1={n.closed.y} x2={layout.hubs[n.hub].x} y2={layout.hubs[n.hub].y} />
          ))}
        </g>
        <g className="eco__open-edges">
          {layout.openEdges.map(([a, b], i) => (
            <line key={i} x1={layout.nodes[a].open.x} y1={layout.nodes[a].open.y} x2={layout.nodes[b].open.x} y2={layout.nodes[b].open.y} />
          ))}
        </g>

        <g className="eco__hubs">
          <circle cx={W / 2} cy={H / 2} r="150" fill="url(#eco-glow)" />
          {layout.hubs.map((h, i) => (
            <g key={i}>
              <circle cx={h.x} cy={h.y} r="30" className="hub" />
              <rect x={h.x - 7} y={h.y - 4} width="14" height="11" rx="2" className="lock" />
              <path d={`M${h.x - 4.5} ${h.y - 4}v-3a4.5 4.5 0 0 1 9 0v3`} className="lock-arc" />
            </g>
          ))}
        </g>

        <g className="eco__nodes">
          {layout.nodes.map((n, i) => {
            const p = closed ? n.closed : n.open;
            return (
              <g key={i} className={`node ${n.lit ? 'lit' : ''}`} style={{ transform: `translate(${p.x}px, ${p.y}px)` }}>
                <circle r={closed ? 3 : n.size} />
              </g>
            );
          })}
        </g>
      </svg>
      {/* Announce the caption only once the visitor picks a side; the automatic cycle stays quiet. */}
      <figcaption className="eco__caption" aria-live={auto ? 'off' : 'polite'}>
        {closed ? (
          <>
            <strong>Closed:</strong> every business, school and developer depends on a few gatekeepers for access, price and permission.
          </>
        ) : (
          <>
            <strong>Open:</strong> {LABELS.slice(0, 4).join(', ').toLowerCase()} and many more build directly, compete, and choose.
          </>
        )}
      </figcaption>
    </figure>
  );
}
