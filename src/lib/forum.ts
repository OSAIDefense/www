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

const feed = data as { items?: Thread[]; wiki?: { featured?: WikiPage[]; index?: Record<string, string> } };

export const forumUrl = site.forumUrl;
export const wikiUrl = site.forumUrl && `${site.forumUrl}/tags/all`;
export const threads = forumUrl ? (feed.items ?? []) : [];
export const wikiFeatured = forumUrl ? (feed.wiki?.featured ?? []) : [];

/** The wiki page matching the first of these slugs that exists, if any. */
export function wikiPage(...slugs: string[]): { name: string; url: string } | undefined {
  const index = feed.wiki?.index ?? {};
  const hit = slugs.find((s) => Object.hasOwn(index, s));
  return forumUrl && hit ? { name: index[hit], url: `${forumUrl}/tag/${hit}` } : undefined;
}
