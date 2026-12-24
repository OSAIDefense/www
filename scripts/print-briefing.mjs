// Print the page Astro just built, including the same Markdown, links and fonts.
import { existsSync } from 'node:fs';
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const dist = join(import.meta.dirname, '..', 'dist');
const article = join(dist, 'anthropic-briefing/index.html');
const pdf = join(dist, 'anthropic-briefing.pdf');

// Draft pages have no HTML. Never publish a leftover PDF or a broken download.
if (!existsSync(article)) {
  await rm(pdf, { force: true });
  const press = await readFile(join(dist, 'resources/press/index.html'), 'utf8');
  if (press.includes('/anthropic-briefing.pdf')) throw new Error('The press kit links to a missing briefing');
  console.log('No published briefing to print.');
  process.exit(0);
}

const host = (await readFile(join(dist, 'CNAME'), 'utf8')).trim();
const url = new URL(`https://${host}/anthropic-briefing/`);
const executablePath = process.env.CHROME_BIN ||
  (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : '/usr/bin/chromium');
const browser = await chromium.launch({ executablePath });
try {
  const page = await browser.newPage({ javaScriptEnabled: false });
  await page.emulateMedia({ media: 'print' });

  // Resolve relative links against the public URL, but serve only local build files.
  await page.route('**/*', (route) => {
    const request = new URL(route.request().url());
    if (request.origin !== url.origin) return route.abort();
    const path = request.pathname === url.pathname ? article : join(dist, request.pathname);
    return route.fulfill({ path });
  });
  await page.goto(url.href);
  await page.evaluate(() => document.fonts.ready);
  if (!(await page.locator('main .prose').innerText()).trim()) throw new Error('Empty briefing');
  await page.pdf({ path: pdf, preferCSSPageSize: true, printBackground: true, tagged: true });
  console.log(`Printed ${pdf}`);
} finally {
  await browser.close();
}
