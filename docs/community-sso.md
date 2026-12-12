# Optional community sign-in

The default build deploys to GitHub Pages as before. It keeps the existing OSAI Defense origin, Community menu, publishing workflow and `/admin` editor. The shared community links and account controls appear only in an explicitly enabled build. GitHub Pages cannot serve OAuth callbacks. Serve the enabled build behind an HTTPS reverse proxy that routes requests to the Node process.

## Use the existing Zapto identity provider

[Mattermost at osai-defense-chat.zapto.org](https://osai-defense-chat.zapto.org) is the existing identity provider and the place where community members create and manage their accounts. The [Mattermost operator guide](https://github.com/csaftoiu/mattermost/blob/osai/upstream-integration/osai/README.md) and [sign-in contract](https://github.com/csaftoiu/mattermost/blob/6a5e3493ce4a0ad473de25bae3ff9b101b7ab117/osai/SSO-CONTRACT.md) cover the trusted OAuth client and shared session flow. Deploy ForumMagnum with its matching client. For a fourth site, follow the [Rocket.Chat integration and deployment instructions](https://github.com/csaftoiu/Rocket.Chat/tree/main/osai).

The shared sign-in plugin uses **one exact origin per role**. Changing `WWWOrigin`, `ForumOrigin`, or `RocketOrigin` changes the shared sign-in and sign-out trip for everyone using that provider. The Zapto provider currently serves the demo. To connect organization domains, agree on a coordinated replacement with its operator, or run an isolated Mattermost copy with its own clients and test accounts. Keep the existing demo's settings in place while preparing and testing a replacement.

1. **Website owner.** Give the Mattermost operator the role (website), the exact browser origin `https://osaidefense.org`, and the callback `https://osaidefense.org/auth/osai/callback`. Agree on the exact forum and optional Rocket.Chat origins at the same time.
2. **Mattermost operator.** In **System Console → Integrations → OAuth 2.0 Applications**, create a trusted application with that exact callback. In **System Console → Plugins → OSAI Defense sign-in**, add its client ID to **OAuth app ids allowed to read profiles** (`ProfileClientIDs`). Transfer the client ID and secret through a private secret-sharing channel. Keep the existing role origins until the app owners confirm readiness.
3. **Website owner.** Build and start the Node service below. Check the callback, a valid deep-link return, rejection of a return outside the configured origins, and anonymous access before the coordinated switch.

## Build the enabled site

Use Node 24, a clean checkout of the reviewed commit, and a separate release directory for each build. These example values connect `osaidefense.org` and `forum.osaidefense.org` to the Zapto provider after an agreed cutover. Use the actual browser origins without a trailing slash. GitHub Pages keeps serving the default build until you change routing.

```sh
export PUBLIC_COMMUNITY_SSO=1
export PUBLIC_SITE_URL=https://osaidefense.org
export PUBLIC_FORUM_URL=https://forum.osaidefense.org
export PUBLIC_CHAT_URL=https://osai-defense-chat.zapto.org
# Set only if this is the agreed, reachable fourth origin:
# export PUBLIC_ROCKET_URL=https://osai-defense-rocket.zapto.org

npm ci
npm run data:officials
npm run data:forum
npm run build
```

Check that the forum importer reports the intended origin. For other public data feeds, use the configuration in the main README. Configure forms, analytics and editing separately for the release's hostname. On a preview origin, deny access to `/admin` at the proxy and leave production form variables unset.

## Run the Node service

Provide these values at runtime through a private service configuration or secret manager outside the checkout. Client secrets belong only in the Node runtime. Keep them out of Pages, browser code, build variables, Git and logs.

| Variable | Example value |
| --- | --- |
| `OSAI_WWW_URL` | `https://osaidefense.org` |
| `OSAI_FORUM_URL` | `https://forum.osaidefense.org` |
| `OSAI_CHAT_URL` | `https://osai-defense-chat.zapto.org` |
| `OSAI_ROCKET_URL` | Same as `PUBLIC_ROCKET_URL` if enabled, otherwise unset |
| `OSAI_CHAT_BACKEND_URL` | `https://osai-defense-chat.zapto.org`. This public HTTPS origin exposes native OAuth, REST and the plugin profile feed at `/plugins/org.osaidefense.sso/api/v1/profiles`. |
| `OSAI_SSO_CLIENT_ID`, `OSAI_SSO_CLIENT_SECRET` | The trusted website credentials supplied privately by the Mattermost operator |
| `OSAI_ADMIN_MM_ID` | Optional immutable Mattermost user ID. Leave unset if the website needs no admin flag. |
| `PORT` | Loopback port for Node, defaults to 8080 |

Run `npm start` from the release directory under your service manager. Send the website's HTTPS traffic to the loopback port and preserve the original Host. Disable query-string logging on `/auth/osai/*` at every proxy or use log fields that exclude the query. Also keep authorization codes and cookies out of error logging. The service uses host-only Secure, HttpOnly cookies and authenticated OAuth callbacks.

The website accepts return URLs only on the exact configured HTTPS website, forum, Mattermost and optional Rocket.Chat origins, including the port if configured. Use the same origin set on every participating site. An off-list URL falls back to the website home page.

## Verify, activate, and roll back

On an isolated provider and staging origin, check that anonymous homepage and deep links return 200 without redirects. Register the trusted client for the exact staging HTTPS callback. With a synthetic account, sign in from a deep link with a query and fragment, confirm all other sites recognize the same profile, change the display name in Mattermost and verify the website shows it when revisited. Sign out and confirm every site returns to anonymous state.

For the coordinated cutover, the app owners first make the new routes and callbacks reachable. Then the Mattermost operator sets `ForumOrigin` and `WWWOrigin` (**Website origin**) to the agreed origins. For a fourth site, first make Rocket.Chat publicly reachable and enable the website and forum return allowlists. Set `RocketOrigin` in Mattermost last. Repeat the browser checks against the new public origins.

Keep the prior provider origin settings, trusted clients, app releases and reverse-proxy configuration. To roll back, have the Mattermost operator revert the affected origin settings first. For a four-site cutover, disable or restore the Rocket hop before reverting the app settings. Restore the previous website and forum releases and matching runtime configuration. To restore the original static site, point the origin back at the previous Pages deployment or release. After restoring the sites, remove the replacement OAuth client if no site uses it. The website has no database migration.
