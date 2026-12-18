import { getCollection } from 'astro:content';
import type { Card } from './og';
import { taglines } from './site-content';
import { isPublishable, formatDate, STATES } from './legislation';
import { getTrackerItems } from './tracker-data';
import { TILE } from '../data/legislatures';

export const defaultCard: Card = {
  kicker: 'Keep AI open',
  title: /[.!?…]$/.test(taglines.title) ? taglines.title : `${taglines.title}.`,
};

/** Share cards for fixed pages, keyed by page path. */
const PAGES: Record<string, Card> = {
  '/': defaultCard,
  '/why-open-ai/': { kicker: 'Why open models', title: 'The future of AI should not belong to two or three companies.' },
  '/open-ai-explained/': { kicker: 'Open models explained', title: 'Ten questions. Plain answers.', footer: 'Open weights, open source and why the difference matters.' },
  '/who-this-affects/': { kicker: 'Who this affects', title: 'This affects more than Silicon Valley.' },
  '/principles/': { kicker: 'Our principles', title: 'A policy framework to keep AI open.' },
  '/policy-tracker/': { kicker: 'Policy tracker', title: 'The decisions being made today will shape who controls AI tomorrow.', footer: 'Congress, the White House and the states, sourced to the official record.' },
  '/policy-tracker/all-legislation/': { kicker: 'All-in-one AI tracker', title: 'Every AI bill. One place.', footer: 'Collected from official records and updated daily.' },
  '/policy-tracker/federal/': { kicker: 'Policy tracker', title: 'Federal legislation and executive action on AI.' },
  '/policy-tracker/federal/house/': { kicker: 'Policy tracker', title: 'AI bills in the U.S. House of Representatives.' },
  '/policy-tracker/federal/senate/': { kicker: 'Policy tracker', title: 'AI bills in the U.S. Senate.' },
  '/policy-tracker/federal/executive/': { kicker: 'Policy tracker', title: 'Executive actions on AI.' },
  '/policy-tracker/state/': { kicker: 'State by state', title: 'AI legislation in all 50 states.' },
  '/influence/': { kicker: 'Money & influence', title: 'Follow the money in AI policy.', footer: 'Lobbying and campaign finance, from official disclosures.' },
  '/take-action/': { kicker: 'Take action', title: 'Your voice matters. Make it heard.', footer: 'Two minutes. Your lawmakers. Your voice.' },
  '/take-action/find-your-representatives/': { kicker: 'Find your representatives', title: 'Who speaks for you on AI?', footer: 'Enter your ZIP code to reach your lawmakers.' },
  '/campaigns/': { kicker: 'Campaigns', title: 'Pick a campaign. Make a call. Change the outcome.' },
  '/research/': { kicker: 'Research & insights', title: 'Serious analysis for a serious debate.' },
  '/resources/': { kicker: 'Resources', title: 'Go to the source.' },
  '/resources/glossary/': { kicker: 'Glossary', title: 'AI policy, in plain English.' },
  '/resources/press/': { kicker: 'Press kit', title: 'For journalists and partners.' },
  '/about/': { kicker: 'About OSAI Defense', title: 'The public voice for keeping AI open.' },
  '/who-we-are/': { kicker: 'About OSAI Defense', title: 'Who we are' },
  '/join/': { kicker: 'Join the movement', title: taglines.footer, footer: 'Keep AI open. Keep innovation competitive.' },
  '/contact/': { kicker: 'Contact', title: 'Get in touch.' },
  '/privacy/': { kicker: 'Privacy', title: 'Your information, handled with care.' },
};

const FORCE = { law: 'Law', proposed: 'Proposed', 'not-law': 'Not law' } as const;

let cache: Promise<Map<string, Card>> | null = null;

/** Every page's share card, keyed by page path ("/policy-tracker/us-119-s-2938/"). */
export function allCards() {
  cache ??= build();
  return cache;
}

async function build() {
  const cards = new Map<string, Card>(Object.entries(PAGES));
  const items = await getTrackerItems();

  for (const i of items) {
    const where = i.jurisdiction === 'federal' ? (i.chamber && i.chamber !== 'Executive' ? `Federal · ${i.chamber}` : 'Federal') : i.jurisdictionLabel;
    cards.set(`/policy-tracker/${i.id}/`, {
      kicker: where,
      title: i.title,
      chips: [
        ...(i.title.replace(/\s/g, '') === i.number.replace(/\s/g, '') ? [] : [{ label: i.number, tone: 'plain' as const }]),
        { label: FORCE[i.force], tone: i.force },
        { label: i.statusLabel, tone: 'plain' },
      ],
      footer: `Tracked from the official record. Verified ${formatDate(i.verifiedAt)}.`,
    });
  }

  for (const st of Object.keys(TILE)) {
    const mine = items.filter((i) => i.jurisdiction === st);
    const laws = mine.filter((i) => i.force === 'law').length;
    cards.set(`/policy-tracker/state/${st.toLowerCase()}/`, {
      kicker: 'State AI legislation',
      title: STATES[st],
      chips: mine.length
        ? [
            { label: `${mine.length} tracked`, tone: 'plain' },
            ...(laws ? [{ label: `${laws} enacted`, tone: 'law' as const }] : []),
          ]
        : [],
      footer: `What ${STATES[st]} is doing on AI, and who to call about it.`,
    });
  }

  for (const r of await getCollection('research')) {
    if (!isPublishable(r.data.review)) continue;
    cards.set(`/research/${r.id}/`, {
      kicker: r.data.kind,
      title: r.data.title,
      footer: `${r.data.author} · ${formatDate(r.data.published.toISOString())}`,
    });
  }

  for (const p of await getCollection('pages', (p) => !p.data.draft)) {
    cards.set(`/${p.id}/`, { kicker: 'OSAI Defense', title: p.data.title });
  }

  for (const c of await getCollection('campaigns')) {
    if (!isPublishable(c.data.review)) continue;
    cards.set(`/campaigns/${c.id}/`, { kicker: 'Take action', title: c.data.title, footer: 'Two minutes. Your lawmakers. Your voice.' });
  }

  return cards;
}

/** Image path for a page path: "/" → "/og/home.png", "/a/b/" → "/og/a/b.png". */
export const cardPath = (page: string) => {
  const slug = page.replace(/^\/|\/$/g, '');
  return `/og/${slug || 'home'}.png`;
};
