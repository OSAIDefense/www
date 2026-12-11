// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

import react from '@astrojs/react';

export default defineConfig({
  site: 'https://osaidefense.org',
  trailingSlash: 'ignore',
  integrations: [sitemap(), react()],
  build: { format: 'directory' },
});