/**
 * The site in plain text for AI tools, following the llms.txt convention
 * (https://llmstxt.org): /llms.txt is the map, /llms-full.txt the full text.
 * Both are built from the same content as the pages, so they never go stale,
 * and they show only what the pages show (published bills, positions,
 * campaigns and articles).
 */
import { getCollection } from 'astro:content';
import { site } from '../site.config';
import { getLegislation } from './tracker-data';
import { POSITION_LABEL, STATUS_LABEL, isPublishable, jurisdictionLabel, formatDate } from './legislation';
import { pillars, principles, explainers } from './site-content';
import { glossary } from '../data/resources';
import { CLAIM_LABEL } from '../data/claim-labels';
import { EFFECT_GROUP_LABEL } from './bill-status.mjs';

/** Drop a trailing period so sentences can be joined without doubling it. */
const bare = (t: string) => t.trim().replace(/\.+$/, '');

const u = (path: string) => `${site.url}${path}`;

/** House style: no em dashes, in any text we serve. */
export const plain = (s: string) => s.replace(/\s*\u2014\s*/g, ', ');

export function textResponse(body: string) {
  return new Response(plain(body).replace(/\n{3,}/g, '\n\n').trimEnd() + '\n', {
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
}

/** Strip Markdown to readable plain text, keeping link targets. */
function unmark(md: string) {
  return md
    .replace(/^import .*$/gm, '')
    // Keep an article's own headings below this file's section headings.
    .replace(/^#{1,6} /gm, '#### ')
    // Keep the article's labels (Fact, Our argument...) so readers can tell fact from opinion.
    .replace(/<span class="claim[^"]*">([^<]+)<\/span>\s*/g, '[$1] ')
    .replace(/<[^>]+>/g, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\((\/[^)]*)\)/g, (_, t, p) => `${t} (${u(p)})`)
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    // Bold and italics, on one line, not inside a word or a link (so URLs and file globs keep their * and _).
    .replace(/\*\*(?=\S)([^\n]*?\S)\*\*/g, '$1')
    .replace(/(?<![\p{L}\p{N}_])__(?=\S)([^\n]*?\S)__(?![\p{L}\p{N}_])/gu, '$1')
    .replace(/(?<![\p{L}\p{N}*\/\[`])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![\p{L}\p{N}*])/gu, '$1')
    .trim();
}

export async function loadContent() {
  // Congress first, then the states in alphabetical order, each by bill number.
  const place = (l: { data: { jurisdiction: string } }) => (l.data.jurisdiction === 'federal' ? '' : jurisdictionLabel(l.data.jurisdiction));
  const legislation = (await getLegislation()).sort(
    (a, b) => place(a).localeCompare(place(b), 'en') || a.data.number.localeCompare(b.data.number, 'en', { numeric: true }),
  );
  const reviewed = legislation.filter((l) => l.data.analysis && isPublishable(l.data.analysis.review));
  const campaigns = (await getCollection('campaigns'))
    .filter((c) => isPublishable(c.data.review))
    .sort((a, b) => Number(b.data.status === 'active') - Number(a.data.status === 'active') || a.data.title.localeCompare(b.data.title, 'en'));
  const research = (await getCollection('research'))
    .filter((r) => isPublishable(r.data.review))
    .sort((a, b) => b.data.published.valueOf() - a.data.published.valueOf());
  const pages = (await getCollection('pages', (p) => !p.data.draft)).sort((a, b) => a.data.title.localeCompare(b.data.title, 'en'));
  const withEffects = legislation.filter((l) => l.data.openModelEffects);
  return { legislation, reviewed, withEffects, campaigns, research, pages };
}

type Effects = NonNullable<Leg['data']['openModelEffects']>;

/** Where a bill could hurt open models, as plain text with the same labels the page uses. */
function effectsText(e: Effects) {
  const cite = (c?: string | null) => (c ? ` (${c})` : '');
  return [
    `Based on: ${e.basedOn}`,
    ...e.groups.map(
      (g) =>
        `${EFFECT_GROUP_LABEL[g.who]}:\n${g.points
          .map((p) => `- [${p.basis === 'text' ? 'From the text' : 'Our reading'}] ${p.text}${cite(p.cite)}`)
          .join('\n')}`,
    ),
    e.costs?.length ? `Costs for everyday people:\n${e.costs.map((c) => `- [Prediction] ${c.text}`).join('\n')}` : '',
    e.notTouched ? `[Our reading] ${e.notTouched}` : '',
    e.protects?.length
      ? `Where it protects open models:\n${e.protects.map((l) => `- [${l.basis === 'reading' ? 'Our reading' : 'From the text'}] ${l.text}${cite(l.cite)}`).join('\n')}`
      : '',
    e.limits?.length ? `What limits these effects:\n${e.limits.map((l) => `- ${l.basis === 'reading' ? '[Our reading] ' : ''}${l.text}${cite(l.cite)}`).join('\n')}` : '',
    `Checked against the text on ${formatDate(e.verifiedAt)}.`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

type Content = Awaited<ReturnType<typeof loadContent>>;
type Leg = Content['legislation'][number];

const billName = (l: Leg) =>
  `${l.data.jurisdiction === 'federal' ? '' : `${jurisdictionLabel(l.data.jurisdiction)} `}${l.data.number}${l.data.title === l.data.number ? '' : `, ${l.data.title}`}`;
/** A stated position: only from a review the team has approved, and not "Under review". */
const position = (l: Leg) =>
  l.data.analysis?.review?.status === 'approved' && l.data.analysis.position !== 'under-review' ? POSITION_LABEL[l.data.analysis.position] : null;

export async function llmsTxt() {
  const { legislation, campaigns, research, pages } = await loadContent();
  const forum = site.forumUrl;
  const out: string[] = [
    `# ${site.name}`,
    `> ${site.description} Every bill and law on this site links to its official government source.`,
    `${site.name} is a nonpartisan advocacy and education project. Under "Bills we track", a bill shows "Our position" only where the team has published a review of it. Every other bill is one we track and explain without a formal position; a campaign page listing a bill as related legislation does not by itself mean we support or oppose it. Campaigns and articles marked (draft) have not been finally agreed by the team. For the full text of our principles, explainers, bill reviews, campaigns and articles in one file, see ${u('/llms-full.txt')}.`,

    '## Bills we track',
    ...legislation.map((l) => {
      const p = position(l);
      return `- [${billName(l)}](${u(`/policy-tracker/${l.id}/`)}): ${STATUS_LABEL[l.data.status]}${p ? `. Our position: ${p}` : ''}`;
    }),

    '## Campaigns',
    ...campaigns.map(
      (c) => `- [${c.data.title}](${u(`/campaigns/${c.id}/`)}): ${c.data.short}${c.data.review.status === 'draft' ? ' (draft)' : ''}${c.data.status === 'active' ? '' : ` (${c.data.status})`}`,
    ),

    '## Take action',
    `- [Find your representatives](${u('/take-action/find-your-representatives/')}): U.S. House, Senate and state legislators ${site.formsEndpoint ? 'by ZIP code or street address' : 'by ZIP code'}, with phone numbers and scripts`,
    `- [Comment on federal AI rules](${u('/take-action/comment-periods/')}): open public comment periods on AI from the Federal Register, with deadlines and how to comment`,
    `- [All ways to take action](${u('/take-action/')})`,
    `- [Join the coalition](${u('/join/')})`,

    '## The issue',
    `- [Why open models](${u('/why-open-ai/')})`,
    `- [Open models explained](${u('/open-ai-explained/')}): plain-English answers to common questions`,
    `- [Who this affects](${u('/who-this-affects/')})`,
    `- [Our principles](${u('/principles/')})`,

    '## Policy tracker',
    `- [Reviewed tracker](${u('/policy-tracker/')}): hand-verified AI bills and laws that affect open models`,
    `- [Every AI bill](${u('/policy-tracker/all-legislation/')}): all AI legislation in Congress and the 50 states, from official feeds, refreshed every 6 hours`,
    `- [Congress and executive actions](${u('/policy-tracker/federal/')})`,
    `- [State by state](${u('/policy-tracker/state/')})`,
    `- [Money and influence](${u('/influence/')}): federal lobbying, FEC and state disclosure data`,

    '## Research and insights',
    ...research.map(
      (r) =>
        `- [${r.data.title}](${u(`/research/${r.id}/`)}): ${r.data.kind}, ${formatDate(r.data.published.toISOString().slice(0, 10))}${r.data.review.status === 'draft' ? ' (draft)' : ''}. ${r.data.dek}`,
    ),
    `- [All research](${u('/research/')})`,
    `- [Glossary](${u('/resources/glossary/')})`,
    `- [Resources](${u('/resources/')}): official sources and guides`,

    ...(forum
      ? ['## Community', `- [Community forum](${forum}/): public discussion of AI policy and open models`, `- [Community wiki](${forum}/tags/all): reference pages anyone can improve`]
      : []),

    '## About',
    `- [About ${site.name}](${u('/about/')}), including editorial standards`,
    `- [Who we are](${u('/who-we-are/')})`,
    ...pages.map((p) => `- [${p.data.title}](${u(`/${p.id}/`)})${p.data.description ? `: ${p.data.description}` : ''}`),
    `- [Press kit](${u('/resources/press/')}): press contact ${site.pressEmail}`,
    `- [Contact](${u('/contact/')}): ${site.contactEmail}`,

    '## Optional',
    `- [Full text](${u('/llms-full.txt')}): principles, explainers, bill reviews, campaigns and articles in one plain-text file`,
    `- [Latest tracked bills (JSON)](${u('/bills-to-watch.json')})`,
    `- [Source code](${site.social.github})`,
  ];
  return textResponse(out.join('\n\n').replace(/\n\n- /g, '\n- ').replace(/(## [^\n]+)\n- /g, '$1\n\n- '));
}

export async function llmsFullTxt() {
  const { reviewed, withEffects, campaigns, research, pages } = await loadContent();
  const s: string[] = [
    `# ${site.name}: full text`,
    `> ${site.description}`,
    `Source: ${site.url}. This file collects the site's own words so AI tools can quote us accurately. Our formal positions on bills are stated only in the bill reviews below. Campaigns, articles and bill reviews marked draft have not been finally agreed by the team. Each reviewed bill lists its official government sources, and every tracked bill's page links to its official text. Index: ${u('/llms.txt')}.`,

    '## What we stand for',
    ...pillars.map((p) => `### ${p.title}\n\n${p.body}\n\n${p.detail}`),

    '## Our principles',
    `Page: ${u('/principles/')}`,
    ...principles.map((p, i) => `${i + 1}. ${bare(p.title)}: ${p.body}`),

    '## Open models explained',
    `Page: ${u('/open-ai-explained/')}`,
    ...explainers.map((e) =>
      [
        `### ${e.q}`,
        e.short,
        e.plain.map((p) => `[${CLAIM_LABEL[p.kind]}] ${p.text}`).join('\n\n'),
        e.technical ? `Technical detail: ${e.technical}` : '',
        e.sources ? `Sources:\n${e.sources.map((x) => `- ${x.label}: ${x.url}`).join('\n')}` : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
    ),

    '## Bills we have reviewed',
    ...reviewed.map((l) => {
      const d = l.data;
      const who = (role: string) =>
        d.sponsors.filter((x) => x.role === role).map((x) => `${x.name}${x.party || x.state ? ` (${[x.party, x.state].filter(Boolean).join('-')})` : ''}`);
      const sponsors = who('sponsor');
      const cosponsors = who('cosponsor');
      return [
        `### ${billName(l)}`,
        `Page: ${u(`/policy-tracker/${l.id}/`)}`,
        `Jurisdiction: ${d.jurisdiction === 'federal' ? 'U.S. federal' : jurisdictionLabel(d.jurisdiction)}. Session: ${d.session}. Status: ${STATUS_LABEL[d.status]}. ${bare(d.statusDetail)}.${d.latestAction ? ` Latest action (${formatDate(d.latestAction.date)}): ${bare(d.latestAction.text)}.` : ''}`,
        sponsors.length ? `Sponsors: ${sponsors.join(', ')}.${cosponsors.length ? ` Cosponsors: ${cosponsors.join(', ')}.` : ''}` : '',
        `What it does: ${d.factualSummary}`,
        `Why it matters for open models: ${d.openAIRelevance}`,
        position(l)
          ? `Our position: ${position(l)}.\n\n${d.analysis!.summary}`
          : `Our review (${d.analysis!.review?.status === 'approved' ? 'no formal position yet' : 'draft'}):\n\n${d.analysis!.summary}`,
        `Official sources:\n${d.sources.map((x) => `- ${x.label}: ${x.url}`).join('\n')}`,
        `Facts verified ${formatDate(d.verifiedAt)}.`,
      ]
        .filter(Boolean)
        .join('\n\n');
    }),

    '## How bills could affect open models',
    'Our analysis of where each bill or law could hurt open-source and open-weight AI, and where it protects them. This is not a formal position: positions appear only in the bill reviews above. [From the text] points cite the section they come from; [Our reading] is our interpretation; [Prediction] is our forecast.',
    ...withEffects.map((l) => [`### ${billName(l)}`, `Page: ${u(`/policy-tracker/${l.id}/`)}`, effectsText(l.data.openModelEffects!)].join('\n\n')),

    '## Campaigns',
    ...campaigns.map((c) => {
      const d = c.data;
      return [
        `### ${d.title}${d.review.status === 'draft' ? ' (draft)' : ''}${d.status === 'active' ? '' : ` (${d.status})`}`,
        `Page: ${u(`/campaigns/${c.id}/`)}`,
        d.short,
        `What is happening: ${d.whatIsHappening}`,
        `Why it matters: ${d.whyItMatters}`,
        `What we believe: ${d.whatWeBelieve}`,
        `The ask: ${d.theAsk}`,
        `Talking points:\n${d.talkingPoints.map((t) => `- ${t}`).join('\n')}`,
      ].join('\n\n');
    }),

    '## Research and insights',
    ...research.map((r) =>
      [
        `### ${r.data.title}${r.data.review.status === 'draft' ? ' (draft)' : ''}`,
        `Page: ${u(`/research/${r.id}/`)}`,
        `${r.data.kind} by ${r.data.author}${r.data.authorRole ? `, ${r.data.authorRole}` : ''}. Published ${formatDate(r.data.published.toISOString().slice(0, 10))}.`,
        r.data.dek,
        unmark(r.body ?? ''),
        r.data.citations.length ? `Citations:\n${r.data.citations.map((x) => `- ${x.label}: ${x.url}`).join('\n')}` : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
    ),

    ...pages.flatMap((p) => [`## ${p.data.title}`, `Page: ${u(`/${p.id}/`)}`, unmark(p.body ?? '')]),

    '## Glossary',
    `Page: ${u('/resources/glossary/')}`,
    ...glossary.map((g) => `- ${g.term}: ${g.def}`),

    '## Contact',
    `General: ${site.contactEmail}. Press: ${site.pressEmail}. Web: ${u('/contact/')}.`,
  ];
  return textResponse(s.join('\n\n'));
}
