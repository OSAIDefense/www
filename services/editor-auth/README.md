# Editor sign-in

Usernames, passwords and roles for the website editor at [osaidefense.org/admin](https://osaidefense.org/admin/). This is [Sveltia CMS Additions](https://sveltiacms.app/en/docs/additions) (MIT), pinned in `package.json` and running as a Cloudflare Worker at editor.osaidefense.org. This folder is only configuration.

It checks who someone is, then gives their browser a short-lived GitHub token limited to this repository and their role. Page content goes straight from the browser to GitHub, not through this service.

## Deploy

```sh
npm install
npm run deploy
```

The deploy uploads `ADMIN_SECRET` from `.secrets/editor-auth.env`, next to the repository and never in it. That secret unlocks the setup wizard (**Use Admin Secret** on the sign-in page) and protects the stored data, so keep a copy in a password manager.

## Keeping it safe

- The GitHub App it uses should be installed on this repository only.
- List only `osaidefense.org` under **Administration > Domains**.
- To update, change the pinned `@sveltia/cms-additions` version after reading its release notes, then deploy again.
- If no admin can sign in, the setup wizard can reset an admin's password.
