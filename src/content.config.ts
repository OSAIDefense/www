import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { openModelEffects } from './lib/bill-status.mjs';

/* ------------------------------------------------------------------ *
 * Legislation and executive actions
 *
 * Every factual field must come from an official government record
 * listed in `sources`. Editorial fields (analysis, recommended action)
 * are gated by `review` through isPublishable(): while site.prelaunch is
 * true, drafts are shown too. `openModelEffects` (where a bill could hurt
 * open models) is our analysis but not a position, so it has no review gate.
 * ------------------------------------------------------------------ */
export const TOPICS = [
  'open-weights',
  'open-source',
  'licensing',
  'frontier-safety',
  'disclosure',
  'liability',
  'compute',
  'state-regulation',
  'preemption',
  'procurement',
  'competition',
] as const;

export const STATUSES = [
  'introduced',
  'in-committee',
  'passed-one-chamber',
  'passed-legislature',
  'enacted',
  'vetoed',
  'failed',
  'signed-order',
] as const;

const source = z.object({ label: z.string(), url: z.string().url() });

const review = z.object({
  status: z.enum(['draft', 'approved']),
  reviewedBy: z.string().nullish(),
  reviewedAt: z.string().nullish(),
});

const legislation = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/legislation' }),
  schema: z.object({
    jurisdiction: z.string(), // 'federal' or two-letter state code
    type: z.enum(['bill', 'executive-order', 'regulation']),
    chamberOrigin: z.string().nullish(),
    number: z.string(),
    session: z.string(),
    title: z.string(),
    officialTitle: z.string().nullish(),
    sponsors: z
      .array(
        z.object({
          name: z.string(),
          party: z.string().nullish(),
          state: z.string().nullish(),
          role: z.enum(['sponsor', 'cosponsor']).default('sponsor'),
        }),
      )
      .default([]),
    cosponsorCount: z.number().nullish(),
    introducedDate: z.string().nullish(),
    committees: z.array(z.string()).default([]),
    status: z.enum(STATUSES),
    statusDetail: z.string(),
    latestAction: z.object({ date: z.string(), text: z.string() }).nullish(),
    topics: z.array(z.enum(TOPICS)).default([]),
    factualSummary: z.string(),
    openAIRelevance: z.string(),
    /** A later law that amended, or repealed and reenacted, this one. */
    supersededBy: z
      .object({ id: reference('legislation'), relation: z.enum(['amended', 'repealed-and-reenacted']) })
      .strict()
      .nullish(),
    sources: z.array(source).min(1),
    verifiedAt: z.string(),
    notes: z.string().nullish(),

    /** OSAI Defense editorial layer: only rendered when review.status is approved. */
    analysis: z
      .object({
        position: z.enum(['support', 'oppose', 'support-with-changes', 'oppose-unless-amended', 'monitoring', 'under-review']),
        summary: z.string(),
        review,
      })
      .nullish(),
    recommendedAction: z
      .object({
        text: z.string(),
        campaign: z.string().nullish(),
        review,
      })
      .nullish(),
    openModelEffects: openModelEffects.nullish(),
  }),
});

/* ------------------------------------------------------------------ *
 * Research & insights: briefs, analysis, testimony, letters...
 * ------------------------------------------------------------------ */
const research = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/research' }),
  schema: z.object({
    title: z.string(),
    dek: z.string(),
    kind: z.enum([
      'Policy Brief',
      'Legislative Analysis',
      'Research Report',
      'Testimony',
      'Regulatory Filing',
      'Industry Development',
      'Commentary',
      'Open Letter',
      'Coalition Announcement',
      'Explainer',
    ]),
    author: z.string(),
    authorRole: z.string().optional(),
    published: z.coerce.date(),
    updated: z.coerce.date().optional(),
    topics: z.array(z.string()).default([]),
    citations: z.array(z.object({ label: z.string(), url: z.string().url() })).default([]),
    review,
  }),
});

/* ------------------------------------------------------------------ *
 * Campaigns: calls to action with scripts and talking points.
 * ------------------------------------------------------------------ */
const campaigns = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/campaigns' }),
  schema: z.object({
    title: z.string(),
    short: z.string(),
    status: z.enum(['active', 'upcoming', 'closed']),
    urgency: z.enum(['normal', 'urgent']).default('normal'),
    audience: z.enum(['federal', 'state', 'both']),
    relatedLegislation: z.array(z.string()).default([]),
    whatIsHappening: z.string(),
    whyItMatters: z.string(),
    whatWeBelieve: z.string(),
    theAsk: z.string(),
    talkingPoints: z.array(z.string()),
    phoneScript: z.string(),
    emailSubject: z.string(),
    emailBody: z.string(),
    shareText: z.string(),
    updated: z.coerce.date(),
    review,
  }),
});

/** Plain pages. A file's name is its address: pages/faq.md is osaidefense.org/faq/. */
const pages = defineCollection({
  // Files that start with an underscore, like _example.md, are not published.
  loader: glob({ pattern: ['**/*.md', '!**/_*.md'], base: './src/content/pages' }),
  schema: z.object({
    title: z.string(),
    description: z.string().nullish(),
    /** Menu to list the page under. Left out, the page is reachable by link only. */
    menu: z.enum(['The Issue', 'Policy Tracker', 'Take Action', 'Learn', 'Community', 'About']).nullish(),
    draft: z.boolean().default(false),
  }),
});

export const collections = { legislation, research, campaigns, pages };
