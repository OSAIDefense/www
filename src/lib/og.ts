import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

const font = (pkg: string, file: string) => readFile(join(process.cwd(), 'node_modules', '@fontsource', pkg, 'files', file));

let fonts: Awaited<ReturnType<typeof loadFonts>> | null = null;
async function loadFonts() {
  return [
    { name: 'Serif', data: await font('source-serif-4', 'source-serif-4-latin-800-normal.woff'), weight: 800 as const, style: 'normal' as const },
    { name: 'Serif', data: await font('source-serif-4', 'source-serif-4-latin-700-normal.woff'), weight: 700 as const, style: 'normal' as const },
    { name: 'Sans', data: await font('public-sans', 'public-sans-latin-700-normal.woff'), weight: 700 as const, style: 'normal' as const },
    { name: 'Sans', data: await font('public-sans', 'public-sans-latin-600-normal.woff'), weight: 600 as const, style: 'normal' as const },
  ];
}

type Node = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, children?: unknown): Node => ({ type, props: { style, children } });

/** 1200×630 share card in the site's visual language. */
export async function renderCard({ kicker, title, footer }: { kicker: string; title: string; footer?: string }) {
  fonts ??= await loadFonts();
  const dots: Node[] = [];
  let seed = 11;
  const r = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  for (let i = 0; i < 70; i++) {
    const s = 4 + r() * 8;
    dots.push(
      h('div', {
        position: 'absolute',
        left: 760 + r() * 420,
        top: r() * 630,
        width: s,
        height: s,
        borderRadius: 999,
        background: r() > 0.75 ? '#ffffff' : '#5b8cff',
        opacity: 0.35 + r() * 0.5,
      }),
    );
  }
  const tree = h(
    'div',
    {
      width: 1200,
      height: 630,
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      padding: '64px 72px',
      background: 'linear-gradient(135deg, #0a1730 0%, #11223f 55%, #1b3157 100%)',
      color: '#ffffff',
      position: 'relative',
      fontFamily: 'Sans',
    },
    [
      ...dots,
      h('div', { display: 'flex', alignItems: 'center', gap: 14 }, [
        h('div', { width: 34, height: 34, borderRadius: 999, border: '5px solid #ffffff', display: 'flex' }),
        h('div', { fontSize: 28, fontWeight: 700, letterSpacing: 1 }, 'OSAI'),
        h('div', { fontSize: 30, fontFamily: 'Serif', fontWeight: 700 }, 'Defense'),
      ]),
      h('div', { display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 880 }, [
        h('div', { fontSize: 24, fontWeight: 700, color: '#8fb0ff', letterSpacing: 3, textTransform: 'uppercase' }, kicker),
        h('div', { fontSize: title.length > 60 ? 62 : 74, fontFamily: 'Serif', fontWeight: 800, lineHeight: 1.04, letterSpacing: -1.5 }, title),
      ]),
      h('div', { display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 24, fontWeight: 600, color: '#c4cfe3' }, [
        h('div', {}, footer ?? 'AI is too important to be controlled by too few.'),
        h('div', { color: '#ffffff', fontWeight: 700 }, 'osaidefense.org'),
      ]),
    ],
  );
  const svg = await satori(tree as never, { width: 1200, height: 630, fonts });
  return new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
}
