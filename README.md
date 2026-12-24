# OSAIDefense.org

The website for OSAI Defense, the public voice for keeping AI open. It is built with [Astro](https://astro.build) and React islands, and is published as static files.

For how the website, forms, editor and forum fit together, and what to do if something breaks, see [ARCHITECTURE.md](ARCHITECTURE.md).

## Run it locally

```sh
npm install
npm run data:officials   # lawmakers and ZIP lookup data (needed for the representative finder)
npm run dev              # http://localhost:4321
```

The other data steps are optional locally. Every page that uses them shows a notice when its data is missing.

| Command | What it builds | Source | Key |
| --- | --- | --- | --- |
| `npm run data:officials` | Senators, House members, state legislators, ZIP → district shards | Senate.gov, House Clerk, house.gov, Open States, Census Bureau | none |
| `npm run data:federal` | Every AI bill in Congress | GovInfo search + BILLSTATUS | `GOVINFO_API_KEY` (api.data.gov) |
| `npm run data:states` | AI bills in all 50 legislatures | Open States API v3 | `OPENSTATES_API_KEY` |
| `npm run data:lobbying` | Federal lobbying reports that mention AI | LDA.gov | `LDA_API_KEY` (optional) |
| `npm run data:fec` | AI-related political committees | OpenFEC | `FEC_API_KEY` (api.data.gov) |
| `npm run data:forum` | Hottest threads on the community forum | The forum’s public GraphQL API | `PUBLIC_FORUM_URL` |

Generated data is written to `public/data/` and is not committed.

## Editing the site

Most of the text on the site can be changed in the browser at [osaidefense.org/admin](https://osaidefense.org/admin/), with no code:

- **Pages:** the front page (including the "Key messages" block), principles, Who We Are biographies, Open Models Explained and the Who This Affects stories
- **Campaigns** and **Research and insights** articles

Edit the shared slogans under **Pages → Taglines** or in [taglines.json](src/content/site/taglines.json). The title tagline appears in the homepage browser tab and default social previews. The footer tagline also appears on share images, the Join page and the press kit. Leave the front page's Join heading blank to use the footer tagline there. The main headline and campaign text are edited separately.

**Saving publishes.** There is no draft or approval step: a save goes straight to `main` and is live a minute or two later. Every save is kept in the repository's history, so any change can be undone. If a change can't be built, the last good version of the site stays up.

**To add a page,** put a Markdown file in `src/content/pages`. The file name is the address: `faq.md` becomes osaidefense.org/faq/. Copy `_example.md` to start.

**Press briefing.** Edit [anthropic-briefing.md](src/content/pages/anthropic-briefing.md) once for both the web page and the PDF. Each Pages build prints the rendered page to [anthropic-briefing.pdf](https://osaidefense.org/anthropic-briefing.pdf) and publishes both together. The press kit links to both versions. Setting `draft: true` removes both versions and their links on the next deploy. Keep generated PDFs out of `public/` and Git.

To preview the Pages build locally, run `npm run build:pages` and open `dist/anthropic-briefing.pdf`. This uses Chrome or Chromium on Linux. Set `CHROME_BIN` to another Chromium-based browser's executable path if needed. The browser's Print command uses the same [print stylesheet](src/styles/briefing-print.css).

**Prefer files?** The same content is plain text in `src/content`: campaigns and articles are Markdown, page text is JSON. With write access, edit there and push to `main`; it publishes the same way.

**Signing in.** People use a username and password, and don't need a GitHub account. An admin adds them in the editor under **Administration**, as an admin, editor or viewer, and can disable them at any time. Editors and admins can both save, which publishes. The sign-in service is in `services/editor-auth`.

**Not editable there, on purpose:** bills, laws and executive actions (`src/content/legislation`). Those records change only against an official government source.

The editor is [Sveltia CMS](https://github.com/sveltia/sveltia-cms) (MIT). Its version is pinned in `package.json`, and `scripts/copy-editor.mjs` copies it into `public/admin` at build time so all of its code is served from this site. The forms are defined in `public/admin/config.yml`, and the rules for page text in `src/lib/site-content.ts`.

## Community forum and wiki

The forum and wiki are one ForumMagnum site, where a wiki page and a tag are the same thing. While the forum is behind a login, the front page shows an "opening soon" section instead, and switches over by itself on the first rebuild after it opens. With `PUBLIC_FORUM_URL` set, the site shows its hottest threads and core wiki pages, and links:

- a **glossary term** to the wiki page with the same slug (`open-weight`, `preemption`)
- a **bill page** to the wiki page named for the bill: `ca-sb-53` for a state bill, `s-2938` or `hr-10152` for a federal one

## How content works

- **Reviewed tracker:** `src/content/legislation/*.json`. Each record must cite at least one official source and carries a `verifiedAt` date. Analysis and recommended actions appear only once `review.status` is `approved`.
- **All-in-one feed:** built automatically from official records. Facts only, labeled unreviewed.
- **Research:** `src/content/research/*.md`. Author, date, citations and claim labels are required.
- **Campaigns:** `src/content/campaigns/*.md`. Phone script, email text, talking points and related bills.
- **FEC committees listed for review:** `data/fec-committees.json`.

While `prelaunch` is `true` in `src/site.config.ts`, entries marked `draft` are public too, with no label. Setting it to `false` hides every entry that isn't marked `approved`.

### Editorial rules

- Never invent legislation, statuses, sponsors, positions or contact details. Every fact links to the official record.
- Label claims: fact, research, argument, prediction, hypothetical or position.
- Illustrative stories are always marked as composite, not real people.
- No policy conclusion is published without human review.

## Configuration

Set these as GitHub repository **variables** (Settings → Secrets and variables → Actions → Variables):

| Variable | Purpose |
| --- | --- |
| `PUBLIC_FORMS_ENDPOINT` | Where sign-up, coalition, story and contact forms POST: `https://forms.osaidefense.org` (see `services/forms`). Forms show a disabled notice until set. |
| `PUBLIC_TURNSTILE_SITE_KEY` | Cloudflare Turnstile site key for the forms (public by design) |
| `PUBLIC_FORUM_URL` | The community forum (ForumMagnum), e.g. `https://forum.osaidefense.org`. When set, the homepage hero shows the hottest threads, "Community" joins the menus and the community panels appear. Unset, all of it stays hidden |
| `PUBLIC_PLAUSIBLE_DOMAIN` or `PUBLIC_CF_ANALYTICS_TOKEN` | Optional cookieless analytics |

Set the API keys above as repository **secrets**.

## Deploy

`.github/workflows/deploy.yml` builds the site and publishes it to GitHub Pages on every push to `main` and on demand. It reuses the last saved copy of the official data, so a text change is live quickly. `.github/workflows/refresh-data.yml` downloads fresh data every 6 hours and then starts a deploy. In Settings → Pages, the source must be **GitHub Actions**. The custom domain comes from `public/CNAME`.
