// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

import react from '@astrojs/react';

const origin = process.env.PUBLIC_SITE_URL ?? 'https://osaidefense.org';
const site = new URL(origin);
if (site.protocol !== 'https:' || site.origin !== origin) {
  throw new Error('PUBLIC_SITE_URL must be an HTTPS origin without a trailing slash');
}

export default defineConfig({
  site: origin,
  trailingSlash: 'ignore',
  integrations: [sitemap(), react()],
  // Inline the site's small stylesheets so they don't delay the first paint.
  build: { format: 'directory', inlineStylesheets: 'always' },
});