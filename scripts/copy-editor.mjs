// Copies the pinned Sveltia CMS package into public/admin, so all of the
// editor's code at /admin is served from our own site, not a public CDN.
// (The page's Content-Security-Policy blocks scripts from anywhere else.)
import { cp, rm } from 'node:fs/promises';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const from = join(root, 'node_modules', '@sveltia', 'cms', 'dist');
const to = join(root, 'public', 'admin');

await cp(join(from, 'sveltia-cms.js'), join(to, 'sveltia-cms.js'));
await rm(join(to, 'chunks'), { recursive: true, force: true });
await cp(join(from, 'chunks'), join(to, 'chunks'), { recursive: true, filter: (f) => !f.endsWith('.map') });
