#!/usr/bin/env node
/**
 * Community forum feed: the latest discussions from the OSAI Defense forum
 * (a ForumMagnum instance), for the "From the community" panels, plus its
 * wiki pages (in ForumMagnum a wiki page and a tag are the same thing).
 *
 *   Source: the forum's public GraphQL API at <PUBLIC_FORUM_URL>/graphql.
 *   Only public posts are returned. We keep the title, author, date, counts,
 *   a short plain-text excerpt and the link; the full discussion stays on
 *   the forum, and every card links through to it.
 *
 * Writes src/data/forum.json, which pages read at build time.
 * Never fails the build: if the forum can't be reached, the last good file
 * is kept and the panels show only the "join the conversation" link.
 *
 * Env: PUBLIC_FORUM_URL (e.g. https://forum.osaidefense.org; unset = feature off),
 *      FORUM_VIEW (magic = most active, new, top; default magic),
 *      FORUM_LIMIT (default 10).
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { noEmDash } from '../lib/text.mjs';

const OUT = join(process.cwd(), 'src', 'data', 'forum.json');
const RAW = (process.env.PUBLIC_FORUM_URL || '').trim().replace(/\/+$/, '');
const VIEW = ['magic', 'new', 'top'].includes(process.env.FORUM_VIEW) ? process.env.FORUM_VIEW : 'magic';
const LIMIT = Math.min(Math.max(Number(process.env.FORUM_LIMIT) || 10, 1), 20);

const FIELDS = `_id title slug pageUrl postedAt baseScore commentCount
  user { displayName }
  contents { plaintextDescription }
  tags { name slug }`;

// Current ForumMagnum takes a selector; older releases take input.terms. Try both.
const QUERIES = [
  `{ posts(selector: { ${VIEW}: {} }, limit: ${LIMIT}) { results { ${FIELDS} } } }`,
  `{ posts(input: { terms: { view: "${VIEW}", limit: ${LIMIT} } }) { results { ${FIELDS} } } }`,
];

const TAG_FIELDS = 'name slug postCount description { plaintextDescription }';
const tagQueries = (view, limit, fields) => [
  `{ tags(selector: { ${view}: {} }, limit: ${limit}) { results { ${fields} } } }`,
  `{ tags(input: { terms: { view: "${view}", limit: ${limit} } }) { results { ${fields} } } }`,
];

const write = (data) => writeFile(OUT, JSON.stringify(data, noEmDash, 2) + '\n');

/** Cut plain text to about n characters at a word boundary. */
function excerpt(text, n = 190) {
  // Drop footnote markers like [1], then collapse whitespace.
  const t = String(text || '').replace(/\[\d+\]/g, '').replace(/\s+/g, ' ').trim();
  if (t.length <= n) return t;
  const cut = t.slice(0, n);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), n - 30)).replace(/[\s,.;:]+$/, '') + '…';
}

async function query(base, q, key) {
  const res = await fetch(`${base}/graphql`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': 'osaidefense-site-build' },
    body: JSON.stringify({ query: q }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
  const body = await res.json();
  if (body.errors?.length) throw new Error(body.errors[0].message);
  const results = body.data?.[key]?.results;
  if (!Array.isArray(results)) throw new Error('unexpected response shape');
  return results;
}

/** Run the first query style this forum understands. */
async function firstOf(base, queries, key) {
  let err;
  for (const q of queries) {
    try {
      return await query(base, q, key);
    } catch (e) {
      err = e;
    }
  }
  throw err;
}

/** Pages about using the forum itself, not worth featuring on our site. */
const HELP_PAGES = new Set(['what-s-a-wikitag']);

/**
 * Wiki pages. `featured` are the ones the forum's admins mark as core topics,
 * topped up with the newest pages that have text. `index` maps every wiki page
 * slug to its name, so the glossary and bill pages can link to a match.
 */
async function wiki(origin) {
  const url = (slug) => `${origin}/tag/${encodeURIComponent(slug)}`;
  const core = await firstOf(origin, tagQueries('coreTags', 12, TAG_FIELDS), 'tags').catch(() => []);
  const newest = await firstOf(origin, tagQueries('allPagesByNewest', 12, TAG_FIELDS), 'tags').catch(() => []);
  const all = await firstOf(origin, tagQueries('allPagesByNewest', 500, 'name slug'), 'tags').catch(() => []);
  const featured = new Map();
  for (const t of [...core, ...newest]) {
    const text = excerpt(t?.description?.plaintextDescription, 140);
    if (t?.slug && t.name && text && !HELP_PAGES.has(t.slug) && !featured.has(t.slug)) {
      featured.set(t.slug, { name: String(t.name), url: url(t.slug), excerpt: text, posts: Number(t.postCount) || 0 });
    }
  }
  return {
    featured: [...featured.values()].slice(0, 6),
    index: Object.fromEntries([...core, ...all].filter((t) => t?.slug && t.name).map((t) => [String(t.slug), String(t.name)])),
  };
}

async function main() {
  if (!RAW) {
    await write({ enabled: false, items: [] });
    console.log('forum: PUBLIC_FORUM_URL not set, panels stay hidden');
    return;
  }
  let base;
  try {
    base = new URL(RAW);
    if (base.protocol !== 'https:') throw new Error('must be https');
  } catch (e) {
    console.warn(`forum: PUBLIC_FORUM_URL is not a valid https URL (${e.message}); leaving the feed as it was`);
    return;
  }
  const origin = base.origin;

  let results;
  try {
    results = await firstOf(origin, QUERIES, 'posts');
  } catch (e) {
    // Behind a login (not open to the public yet): say so, so the site shows "opening soon".
    if (e.status === 401 || e.status === 403) {
      await write({ enabled: true, gated: true, url: origin, items: [] });
      console.warn(`forum: ${origin} is behind a login (HTTP ${e.status}); showing the "opening soon" section`);
      return;
    }
    console.warn(`forum: could not read ${origin}/graphql (${e.message}); keeping the last good feed`);
    try {
      await readFile(OUT);
    } catch {
      await write({ enabled: true, url: origin, items: [] });
    }
    return;
  }

  const items = results
    .filter((p) => p && p._id && p.title)
    .map((p) => {
      // Only ever link to the forum itself, whatever the API returns.
      let url = `${origin}/posts/${encodeURIComponent(p._id)}/${encodeURIComponent(p.slug || '')}`;
      try {
        const u = new URL(p.pageUrl);
        if (u.protocol === 'https:' && u.hostname === base.hostname) url = u.href;
      } catch {}
      return {
        id: String(p._id),
        title: String(p.title).trim(),
        url,
        author: p.user?.displayName ? String(p.user.displayName) : null,
        postedAt: p.postedAt || null,
        comments: Number(p.commentCount) || 0,
        score: Number(p.baseScore) || 0,
        excerpt: excerpt(p.contents?.plaintextDescription),
        tags: (p.tags || []).slice(0, 2).map((t) => String(t.name)),
      };
    });

  const pages = await wiki(origin);
  await write({ enabled: true, url: origin, view: VIEW, generatedAt: new Date().toISOString(), items, wiki: pages });
  console.log(
    `forum: ${items.length} discussions (${VIEW}), ${pages.featured.length} featured wiki pages, ${Object.keys(pages.index).length} wiki pages indexed from ${origin}`,
  );
}

main().catch((e) => {
  console.warn(`forum: ${e.message}; keeping the last good feed`);
});
