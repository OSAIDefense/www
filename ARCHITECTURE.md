# How osaidefense.org works

One page for whoever has to look after this next. Details are in the [README](README.md) and in each service's own README.

## The pieces

| Piece | Address | What it is | Code | Runs on |
| --- | --- | --- | --- | --- |
| Website | osaidefense.org | Static pages built with Astro. No server or database behind them. | this repository | GitHub Pages |
| Forms | forms.osaidefense.org | Receives sign-ups and contact forms. Holds the mailing list. | `services/forms` | Cloudflare Worker and a D1 database |
| Editor sign-in | editor.osaidefense.org | Usernames and passwords for the web editor at osaidefense.org/admin. Optional: everything it edits is a file here. | `services/editor-auth` | Cloudflare Worker |
| Forum and wiki | forum.osaidefense.org | A fork of ForumMagnum. | [OSAIDefense/ForumMagnum](https://github.com/OSAIDefense/ForumMagnum) (start with `OSAI.md`) | Vercel, with a Postgres database. Email goes through Resend. |

The domain is registered at Cloudflare, which also runs its DNS. Mail to press@, info@ and media@osaidefense.org goes to Proton Mail. The forum sends its own mail through Resend.

## How they connect

- **Website to forum:** each build reads the forum's public API for the latest threads and wiki links. If the forum is down, the website still builds and stays up.
- **Forum to forms:** when a new member asks for updates and confirms their email, the forum's server adds them to the mailing list, using a key both sides hold.
- **Website to official sources:** lawmakers, bills, lobbying and campaign finance data come from government records and Open States.

## How a change goes live

1. A change reaches `main`, by `git push` or by saving in the web editor.
2. `deploy.yml` builds the site and publishes it, in about a minute.
3. If the build fails, the last good version stays up.

Every 6 hours, `refresh-data.yml` downloads fresh official data and then starts a deploy.

**To undo a change:** `git revert <commit>` and push.

### How the press briefing PDF is published

Edit [anthropic-briefing.md](src/content/pages/anthropic-briefing.md) for both versions. The [pull request check](.github/workflows/check.yml) and [deployment workflow](.github/workflows/deploy.yml) both run `npm run build:pages`. Astro builds the HTML first. Then [print-briefing.mjs](scripts/print-briefing.mjs) uses Playwright and headless Chrome to print the freshly built page with the [print stylesheet](src/styles/briefing-print.css). It reads the page and fonts from `dist/` so the PDF reflects the same revision as the HTML.

The deployment workflow uploads `dist/` to GitHub Pages, publishing the [web page](https://osaidefense.org/anthropic-briefing/) and [PDF](https://osaidefense.org/anthropic-briefing.pdf) together. Each Pages build regenerates the PDF, so it stays out of Git. If printing fails, the last successful deployment stays live. Setting `draft: true` in the Markdown removes both versions and their press kit links on the next deploy.

## Where things are

| To change | Look in |
| --- | --- |
| Campaigns and articles (Markdown) | `src/content/campaigns`, `src/content/research` |
| New pages (Markdown, file name is the address) | `src/content/pages` |
| Front page, principles, explainers and stories (JSON) | `src/content/site` |
| Tracked bills (JSON, each with an official source) | `src/content/legislation` |
| Page layouts, menus and design | `src/pages`, `src/components`, `src/styles` |
| Data downloads | `scripts` |

## If something breaks

| Problem | First thing to check |
| --- | --- |
| A change isn't showing | The [Actions tab](https://github.com/OSAIDefense/www/actions). A failed build says which file is wrong. |
| The briefing PDF looks wrong or fails to build | Run `npm run build:pages` locally and check `dist/anthropic-briefing.pdf`. Set `CHROME_BIN` to the browser executable if Chrome or Chromium is installed elsewhere. |
| Official data is old | The last "Refresh official data" run. GitHub pauses scheduled runs after 60 days without repository activity. |
| Forms fail | The `osaidefense-forms` Worker's logs in Cloudflare |
| Nobody can sign in to the editor | Edit the files directly, then see `services/editor-auth/README.md` |
| The forum is down | Vercel, then `OSAI.md` in the forum's repository |

## What isn't in this repository

A clone of this repository is a full backup of the website. These need their own access or backup:

- **Accounts:** the GitHub organization, Cloudflare (domain, DNS, forms, editor sign-in), Vercel and the forum's database, and Resend. Each should have at least two people who can get in.
- **The mailing list and form messages:** in the D1 database. `npm run export` in `services/forms` downloads a copy. It is personal data, so never commit it.
- **Forum posts, wiki pages and member accounts:** in the forum's database.
- **Secrets:** `TURNSTILE_SECRET`, `FORUM_KEY` and `ADMIN_SECRET`. The service READMEs say what each one does and where it is kept. Keep a second copy in a shared password manager.
