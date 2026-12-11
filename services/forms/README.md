# OSAI Defense forms service

A Cloudflare Worker at `https://forms.osaidefense.org` that receives the site's forms (policy updates sign-up, coalition, story, contact) and stores them in a Cloudflare D1 database.

- **Spam protection:** a hidden honeypot field, Cloudflare Turnstile, and a limit of five submissions per visitor per minute.
- **Privacy:** no IP addresses or browser details are stored. Each submission keeps the page, form, time and country.
- **Mailing list:** every sign-up goes into `supporters`, one row per email. Every form submission is also kept in `submissions`.

## Commands

Run these in this folder after `npm install`. They use your `cf` sign-in.

| Command | What it does |
| --- | --- |
| `npm test` | Runs the tests in the Workers runtime against a local database |
| `npm run dev` | Runs the Worker locally |
| `npm run deploy` | Deploys to Cloudflare, uploading the Turnstile secret from `~/osaidefense/.secrets/forms.env` |
| `npm run export` | Downloads the mailing list as CSV to `exports/` (not committed) |
| `npm run export -- submissions` | Downloads every submission; or name one form: `signup`, `coalition`, `story`, `contact` |

Schema changes go in `migrations/` and are applied with `npx cf d1 migrations apply <database id>`.

## Secrets

`TURNSTILE_SECRET` is never committed. It lives in `~/osaidefense/.secrets/forms.env` on the maintainer's machine, or can be reissued from the Turnstile widget "OSAI Defense forms" in the Cloudflare dashboard.
