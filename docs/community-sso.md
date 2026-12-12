# Optional community sign-in

The default build deploys to GitHub Pages as before. It keeps the existing OSAI Defense origin, Community menu, publishing workflow and `/admin` editor. The shared community links and account controls appear only in an explicitly enabled build. GitHub Pages cannot serve OAuth callbacks. Serve the enabled build behind an HTTPS reverse proxy that routes requests to the Node process.

## Dependencies

- Deploy ForumMagnum with the community OAuth client configured for the same public origins.
- Use the [Mattermost identity provider implementation and provisioning instructions](https://github.com/csaftoiu/mattermost/tree/main/osai). It provisions the trusted website OAuth client and defines the sign-in, profile, and logout contract.
- For a fourth site, use the [Rocket.Chat integration and deployment instructions](https://github.com/csaftoiu/Rocket.Chat/tree/main/osai). The first three sites work without Rocket.Chat. These two repositories can supply pinned releases until the organization has its own repositories.

## Prepare a release

Use Node 24, a clean checkout of the reviewed commit, and your own HTTPS origins. The example names below are placeholders. Keep a separate release directory for each build. Set the website origin to the actual browser origin, without a trailing slash, and use that exact value to register the callback `<website origin>/auth/osai/callback` in Mattermost.

```sh
export PUBLIC_COMMUNITY_SSO=1
export PUBLIC_SITE_URL=https://www.community.example
export PUBLIC_FORUM_URL=https://forum.community.example
export PUBLIC_CHAT_URL=https://chat.community.example
# Set only if you are activating Rocket.Chat:
# export PUBLIC_ROCKET_URL=https://rocket.community.example

npm ci
npm run data:officials
npm run data:forum
npm run build
```

Check that the forum importer reports the intended origin. For the other public data feeds, use the configuration in the main README. Configure forms, analytics and editing separately for the release's hostname. On a preview origin, deny access to `/admin` at the proxy and leave production form variables unset.

Give the Node process the following environment values via a private service configuration or secret manager, outside the checkout:

| Variable | Value |
| --- | --- |
| `OSAI_WWW_URL` | Same as `PUBLIC_SITE_URL` |
| `OSAI_FORUM_URL` | Same as `PUBLIC_FORUM_URL` |
| `OSAI_CHAT_URL` | Same as `PUBLIC_CHAT_URL` |
| `OSAI_ROCKET_URL` | Same as `PUBLIC_ROCKET_URL`, or unset |
| `OSAI_CHAT_BACKEND_URL` | Server-reachable Mattermost origin that exposes native OAuth, REST and plugin routes. Use HTTPS unless this is a private loopback connection. |
| `OSAI_SSO_CLIENT_ID`, `OSAI_SSO_CLIENT_SECRET` | Trusted website client from Mattermost. Keep the secret out of the build environment. |
| `OSAI_ADMIN_MM_ID` | Optional immutable Mattermost user ID. Leave unset if the website needs no admin flag. |
| `PORT` | Loopback port for Node, defaults to 8080. |

Run `npm start` from the release directory under your service manager. Send the website's HTTPS traffic to the loopback port and preserve the original Host. Disable query-string logging on `/auth/osai/*` at every proxy or use log fields that exclude the query. Also keep authorization codes and cookies out of error logging. The service uses host-only Secure, HttpOnly cookies and authenticated OAuth callbacks.

## Verify and switch

On a staging origin, check that anonymous homepage and deep links return 200 without redirects. Confirm there is a trusted client for the exact staging HTTPS callback. With a synthetic account, sign in from the website, confirm all other sites recognize the same profile, change the display name in Mattermost, then verify the website shows it after refreshing. Sign out and confirm every site returns to anonymous state. Verify optional Rocket.Chat links and auth continuations only after that site is publicly reachable. Enable the Rocket hop in Mattermost after the website and forum accept that origin.

Keep the prior release and reverse-proxy configuration. To roll back a four-site cutover, disable the Rocket hop in Mattermost first, then restore the previous website and forum releases and matching runtime configuration. To restore the original static site, point the origin back at the previous Pages deployment or release. The website has no database migration.
