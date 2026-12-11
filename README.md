# OSAIDefense.org

The website for OSAI Defense, the public voice for open AI. It is built with [Astro](https://astro.build) and React islands, and is published as static files.

## Run it locally

```sh
npm install
npm run data:officials   # lawmakers and ZIP lookup data (needed for the representative finder)
npm run dev              # http://localhost:4321
```

The other data steps are optional locally. Every page that uses them shows a notice when its data is missing.

| Command | What it builds | Source | Key |
| --- | --- | --- | --- |
| `npm run data:officials` | Senators, House members, ZIP → district shards | Senate.gov, House Clerk, house.gov, Census Bureau | none |
| `npm run data:federal` | Every AI bill in Congress | GovInfo search + BILLSTATUS | `GOVINFO_API_KEY` (api.data.gov) |
| `npm run data:states` | AI bills in all 50 legislatures | Open States API v3 | `OPENSTATES_API_KEY` |
| `npm run data:lobbying` | Federal lobbying reports that mention AI | LDA.gov | `LDA_API_KEY` (optional) |
| `npm run data:fec` | AI-related political committees | OpenFEC | `FEC_API_KEY` (api.data.gov) |
| `npm run data:forum` | Hottest threads on the community forum | The forum’s public GraphQL API | `PUBLIC_FORUM_URL` |

Generated data is written to `public/data/` and is not committed.

## How content works

- **Reviewed tracker:** `src/content/legislation/*.json`. Each record must cite at least one official source and carries a `verifiedAt` date. Analysis and recommended actions appear only once `review.status` is `approved`.
- **All-in-one feed:** built automatically from official records. Facts only, labeled unreviewed.
- **Research:** `src/content/research/*.md`. Author, date, citations and claim labels are required.
- **Campaigns:** `src/content/campaigns/*.md`. Phone script, email text, talking points and related bills.
- **FEC committees listed for review:** `data/fec-committees.json`.

While `prelaunch` is `true` in `src/site.config.ts`, drafts render with a "Draft" badge and a preview banner shows on every page.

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
| `PUBLIC_CONTACT_EMAIL` | Shown on the contact page |
| `PUBLIC_PLAUSIBLE_DOMAIN` or `PUBLIC_CF_ANALYTICS_TOKEN` | Optional cookieless analytics |

Set the API keys above as repository **secrets**.

## Deploy

`.github/workflows/deploy.yml` builds the data and the site and publishes it to GitHub Pages on every push to `main`, daily at 10:00 UTC, and on demand. In Settings → Pages, the source must be **GitHub Actions**. The custom domain comes from `public/CNAME`.
