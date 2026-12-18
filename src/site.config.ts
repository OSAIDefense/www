import forum from './data/forum.json';
import { footer as tagline } from './content/site/taglines.json';

/**
 * Site-wide settings. Anything that talks to an outside service stays unset
 * until the OSAI Defense team configures it, and the site says so honestly
 * instead of pretending a form or feed is live.
 */
export const site = {
  name: 'OSAI Defense',
  url: 'https://osaidefense.org',
  tagline,
  description:
    'OSAI Defense defends open-weight AI, open-source software, fair competition and every American’s ability to build with and benefit from artificial intelligence.',

  /**
   * While true, bills, articles and campaigns marked `draft` are public.
   * Setting it to false hides every one that isn't marked `approved`.
   */
  prelaunch: true,

  /**
   * Form submissions (signup, coalition, story, contact) POST JSON here.
   * Set PUBLIC_FORMS_ENDPOINT at build time, e.g. the forms Worker in
   * services/forms. When unset, forms render disabled with a clear notice.
   */
  formsEndpoint: (import.meta.env.PUBLIC_FORMS_ENDPOINT as string | undefined)?.trim().replace(/\/+$/, '') || undefined,

  /** Cloudflare Turnstile site key for the forms, if configured. */
  turnstileSiteKey: import.meta.env.PUBLIC_TURNSTILE_SITE_KEY as string | undefined,

  /** Shown on the contact page and press kit. Both go to the team's Proton inbox. */
  contactEmail: 'info@osaidefense.org',
  pressEmail: 'press@osaidefense.org',

  /**
   * Privacy-friendly analytics (Plausible-compatible domain or Cloudflare
   * Web Analytics token). Nothing loads unless one is set.
   */
  plausibleDomain: import.meta.env.PUBLIC_PLAUSIBLE_DOMAIN as string | undefined,
  cfAnalyticsToken: import.meta.env.PUBLIC_CF_ANALYTICS_TOKEN as string | undefined,

  /**
   * The community forum (ForumMagnum) at its own subdomain, e.g.
   * https://forum.osaidefense.org. When set, "Community" appears in the
   * menus and the "From the community" panels show its latest discussions.
   */
  forumUrl: (import.meta.env.PUBLIC_FORUM_URL as string | undefined)?.replace(/\/+$/, '') || undefined,

  social: {
    github: 'https://github.com/OSAIDefense',
    x: 'https://x.com/OSAIDefense',
    instagram: 'https://www.instagram.com/osaidefense',
  },
} as const;

export type NavLink = { label: string; href: string; blurb?: string };
export type NavItem = NavLink | (NavLink & { children: NavLink[] });

// Still behind a login: link to the "opening soon" section, not the login page.
const forumSoon = Boolean(site.forumUrl) && (forum as { gated?: boolean }).gated === true;

export const nav: NavItem[] = [
  {
    label: 'The Issue',
    href: '/why-open-ai/',
    children: [
      { label: 'Why Open Models', href: '/why-open-ai/', blurb: 'The case in four principles' },
      { label: 'Open Models Explained', href: '/open-ai-explained/', blurb: 'Plain-English answers' },
      { label: 'Who This Affects', href: '/who-this-affects/', blurb: 'Stories beyond Silicon Valley' },
    ],
  },
  {
    label: 'Policy Tracker',
    href: '/policy-tracker/',
    children: [
      { label: 'Reviewed Tracker', href: '/policy-tracker/', blurb: 'Hand-verified bills that matter most' },
      { label: 'Every AI Bill', href: '/policy-tracker/all-legislation/', blurb: 'All-in-one feed: Congress and 50 states' },
      { label: 'Congress & Executive', href: '/policy-tracker/federal/', blurb: 'House, Senate and executive actions' },
      { label: 'State by State', href: '/policy-tracker/state/', blurb: 'All 50 statehouses on a map' },
      { label: 'Money & Influence', href: '/influence/', blurb: 'Lobbying, FEC and state disclosures' },
    ],
  },
  {
    label: 'Take Action',
    href: '/take-action/',
    children: [
      { label: 'Action Center', href: '/take-action/', blurb: 'Start here' },
      { label: 'Find Your Representatives', href: '/take-action/find-your-representatives/', blurb: 'Look up by ZIP code' },
      { label: 'Campaigns', href: '/campaigns/', blurb: 'Active calls to action' },
      { label: 'Comment on Federal Rules', href: '/take-action/comment-periods/', blurb: 'Open comment periods on AI' },
    ],
  },
  {
    label: 'Learn',
    href: '/research/',
    children: [
      { label: 'Research & Insights', href: '/research/', blurb: 'Briefs, analysis and commentary' },
      { label: 'Resources', href: '/resources/', blurb: 'Official sources, guides and glossary' },
      { label: 'Glossary', href: '/resources/glossary/', blurb: 'AI policy terms in plain English' },
      { label: 'Press Kit', href: '/resources/press/', blurb: 'For journalists and partners' },
    ],
  },
  ...(forumSoon
    ? [{ label: 'Community', href: '/#community' }]
    : site.forumUrl
      ? [
          {
            label: 'Community',
            href: site.forumUrl,
            children: [
              { label: 'Forum', href: site.forumUrl, blurb: 'Debate AI policy with the community' },
              { label: 'Wiki', href: `${site.forumUrl}/tags/all`, blurb: 'Reference pages anyone can improve' },
              { label: 'Chat', href: 'https://chat.rockylinux.org/osai', blurb: 'Chat with the OSAI Defense community' },
            ],
          },
        ]
      : []),
  {
    label: 'About',
    href: '/about/',
    children: [
      { label: 'About OSAI Defense', href: '/about/', blurb: 'Mission, approach and standards' },
      { label: 'Who We Are', href: '/who-we-are/', blurb: 'The people behind OSAI Defense' },
      { label: 'Our Principles', href: '/principles/', blurb: 'The policy framework' },
      { label: 'Join the Coalition', href: '/join/', blurb: 'Organizations and supporters' },
      { label: 'Contact', href: '/contact/', blurb: 'Press, policy and general inquiries' },
    ],
  },
] as const;
