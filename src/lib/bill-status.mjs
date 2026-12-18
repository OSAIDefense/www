// Plain module (no astro:content) so node --test can import it.
import { z } from 'astro/zod';

/* ------------------------------------------------------------------ *
 * Where a bill or law could hurt open models.
 *
 * Listing these harms is the organization's mission, not a position on
 * the bill, so it is not gated by review. Every 'text'
 * point carries the section it comes from; 'reading' points are our
 * reading and use could or may. Costs are always shown as a prediction.
 * `quote` is an exact phrase from the source, kept for checking against
 * the saved official texts (~/osaidefense/law-guide/sources, outside the
 * repo); it is not rendered.
 * ------------------------------------------------------------------ */
const textPoint = z
  .object({ basis: z.literal('text'), text: z.string().min(1), cite: z.string().min(1), quote: z.string().min(1).nullish() })
  .strict();
const readingPoint = z.object({ basis: z.literal('reading'), text: z.string().min(1), cite: z.string().min(1).nullish() }).strict();

/** basis 'reading' shows the Our reading label; otherwise the item comes from the text and must cite its section. */
const note = z
  .object({ text: z.string().min(1), cite: z.string().min(1).nullish(), basis: z.enum(['text', 'reading']).nullish() })
  .strict()
  .refine((n) => n.basis === 'reading' || !!n.cite, { message: 'An item from the text needs its section in cite.' });

export const EFFECT_GROUPS = /** @type {const} */ (['developers', 'companies', 'downloaders', 'platforms', 'users']);

/** @type {Record<(typeof EFFECT_GROUPS)[number], string>} */
export const EFFECT_GROUP_LABEL = {
  developers: 'Model developers',
  companies: 'Companies building on open models',
  downloaders: 'People who download and run models',
  platforms: 'Sites that host models',
  users: 'Users',
};

export const openModelEffects = z
  .object({
    basedOn: z.string().min(1),
    groups: z
      .array(
        z
          .object({
            who: z.enum(EFFECT_GROUPS),
            points: z.array(z.discriminatedUnion('basis', [textPoint, readingPoint])).min(1),
          })
          .strict(),
      )
      .default([]),
    costs: z.array(z.object({ text: z.string().min(1) }).strict()).nullish(),
    /** Shown with the Our reading label. */
    notTouched: z.string().min(1).nullish(),
    /** Where the text protects the freedom to use, download, fine-tune, share or deploy open models. */
    protects: z.array(note).nullish(),
    /** What narrows a burden. */
    limits: z.array(note).nullish(),
    verifiedAt: z.string(),
  })
  .strict()
  // A bill that does not hurt open models says so in notTouched instead of listing harms.
  .refine((e) => e.groups.length > 0 || !!e.notTouched, { message: 'Give at least one group, or say in notTouched why there is none.' });

/* ------------------------------------------------------------------ *
 * Does a campaign's text name this bill (and no other)?
 * ------------------------------------------------------------------ */
const BILL_NUMBER = /(?<![\w.])(?:H\.R\.|S\.|H\.B\.|S\.B\.|HB|SB|AB|SF|HF|LB)\s?\d+(?:[A-Z]?-\d+)?[A-Z]?\b/g;
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const compact = (t) => t.replace(/\s/g, '');

export function hasBillNumber(number) {
  return !/pending/i.test(number);
}

/** True when `text` names this bill by number (or by title, if it has no number yet) and names no other bill. */
export function namesBill(text, { number, title }) {
  const own = hasBillNumber(number)
    ? new RegExp(`(?<![\\w.])${esc(number)}(?!\\d)`).test(text)
    : new RegExp(`\\b${esc(title)}\\b(?! of \\d)`).test(text);
  const others = [...text.matchAll(BILL_NUMBER)].some(([m]) => compact(m) !== compact(number));
  return own && !others;
}

/* ------------------------------------------------------------------ *
 * The status line in the "OSAI Defense analysis" block.
 *
 * Returns null when a published analysis (with its position) is shown
 * instead. Otherwise { before, link?, after } so the page can render a
 * link in the middle.
 * ------------------------------------------------------------------ */
function noun(type, group) {
  if (type === 'executive-order') return 'order';
  if (type === 'regulation') return 'rule';
  return group === 'passed' ? 'law' : 'bill';
}

/**
 * @param {object} o
 * @param {string} o.type        'bill' | 'executive-order' | 'regulation'
 * @param {string} o.group       'active' | 'passed' | 'defeated' (statusGroup)
 * @param {string} o.status
 * @param {boolean} o.analysisShown
 * @param {{ title: string, href: string, approved: boolean } | null} [o.campaign]  a campaign that names this bill
 * @param {{ title: string, href: string, relation: 'amended' | 'repealed-and-reenacted' } | null} [o.supersededBy]
 */
export function statusLine({ type, group, status, analysisShown, campaign = null, supersededBy = null }) {
  if (analysisShown) return null;
  const n = noun(type, group);
  if (campaign && group === 'active') {
    return campaign.approved
      ? { before: 'Our campaign on this bill: ', link: campaign, after: '.' }
      : { before: "Our position: still under review. We're tracking this bill. A campaign on it is in draft: ", link: campaign, after: '.' };
  }
  if (group === 'defeated') {
    return { before: status === 'vetoed' ? 'This bill was vetoed. We keep it here for reference.' : 'This bill did not pass. We keep it here for reference.' };
  }
  if (supersededBy) {
    return {
      before: supersededBy.relation === 'amended' ? 'This law was amended by ' : 'This law was repealed and reenacted by ',
      link: supersededBy,
      after: '. We keep it here for reference.',
    };
  }
  return { before: `Our position: still under review. We're tracking this ${n}.` };
}
