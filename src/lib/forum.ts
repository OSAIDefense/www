/**
 * The community forum and wiki (one ForumMagnum site). In ForumMagnum a wiki
 * page and a tag are the same thing, so /tag/<slug> is both the wiki page and
 * the list of discussions about it.
 */
import data from '../data/forum.json';
import { site } from '../site.config';

export type Thread = {
  id: string;
  title: string;
  url: string;
  author: string | null;
  postedAt: string | null;
  comments: number;
  score: number;
  excerpt: string;
  tags: string[];
};
export type WikiPage = { name: string; url: string; excerpt: string; posts: number };

// The JSON's inferred type changes with its contents, so state the shape here.
const feed = data as unknown as {
  gated?: boolean;
  items?: Thread[];
  wiki?: { featured?: WikiPage[]; index?: Record<string, string> };
};

export const forumUrl = site.forumUrl;
/** The forum exists but is still behind a login, so don't send the public there yet. */
export const forumSoon = Boolean(forumUrl) && feed.gated === true;
/** Where to invite people to join, only once the forum is open to the public. */
export const forumJoinUrl = forumUrl && !forumSoon ? forumUrl : undefined;
export const wikiUrl = site.forumUrl && `${site.forumUrl}/tags/all`;
export const threads = forumUrl ? (feed.items ?? []) : [];
export const wikiFeatured = forumUrl ? (feed.wiki?.featured ?? []) : [];

/** The wiki page matching the first of these slugs that exists, if any. */
export function wikiPage(...slugs: string[]): { name: string; url: string } | undefined {
  const index = feed.wiki?.index ?? {};
  const hit = slugs.find((s) => Object.hasOwn(index, s));
  return forumUrl && hit ? { name: index[hit], url: `${forumUrl}/tag/${hit}` } : undefined;
}
