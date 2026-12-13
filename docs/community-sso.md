# Website shared sign-in

The default build for `osaidefense.org` keeps the Pages workflow, CMS and
community menu. Shared sign-in is enabled for the separate `osaid.io` build.
Use Node 24, a clean reviewed checkout and the existing Worker Route.

1. Work with the [Mattermost operator](https://github.com/OSAIDefense/mattermost/pull/1)
   to configure the exact website origin `https://osaid.io` for credentialed
   `GET https://mm.osaid.io/sso/v2/session` and return URLs.
   [auth.osaid.io](https://auth.osaid.io) sends browsers to Mattermost for
   account actions. The shared session hint cookie is scoped to `osaid.io`.
2. Run `npm ci`. To refresh the public forum feed, run
   `PUBLIC_FORUM_URL=https://forum.osaid.io npm run data:forum -- --strict`
   in the release checkout. This refresh is separate from the GitHub Pages
   feed. Run `sh scripts/build-worker.sh` to build `dist/` with the public
   website, forum, Mattermost, Rocket.Chat and auth entry origins.
3. Deploy the build with `wrangler.jsonc` to the existing proxied
   `osaid.io/*` Route. It binds `dist/` as `ASSETS` and runs the Worker first
   for `/auth/osai/*`. The Worker needs only the public `OSAI_AUTH_URL`.
   It redirects old login and logout URLs to the shared entry point and
   clears old website sessions. Its old OAuth callback returns HTTP 410.
   It needs no confidential OAuth client or profile grant.
4. Verify anonymous pages, the exact path, query and fragment on return,
   member status, sign-out and the forum's access to the public bills feed.
   Roll back to a Worker version compatible with the active provider on
   the existing Route. Coordinate any provider version change with the
   forum and chat owners.

For local verification use `wrangler dev --local --infer-origin-from-routes false`
with fixture settings. This does not publish the Worker.
