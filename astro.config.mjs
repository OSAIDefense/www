// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

import react from '@astrojs/react';
import { sitemapDates, lastmodFor } from './src/lib/sitemap-dates.mjs';

const dates = sitemapDates();

export default defineConfig({
  site: 'https://osaidefense.org',
  trailingSlash: 'ignore',
  integrations: [
    sitemap({
      // Tell search engines when a page last changed, where we know it (see src/lib/sitemap-dates.mjs).
      serialize(item) {
        const when = lastmodFor(dates, item.url);
        return when ? { ...item, lastmod: when } : item;
      },
    }),
    react(),
  ],
  // Inline the site's small stylesheets so they don't delay the first paint.
  build: { format: 'directory', inlineStylesheets: 'always' },
});