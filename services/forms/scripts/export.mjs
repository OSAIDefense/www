// Download form data from the live database as CSV.
//
//   npm run export                 the mailing list (people who signed up and haven't unsubscribed)
//   npm run export -- submissions  every submission from every form
//   npm run export -- coalition    one form only: signup, coalition, story, contact or partner
//
// Files go to exports/ in this folder (ignored by git) and are readable only by you.
// Uses your `cf` sign-in; nothing is exposed on the web.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, chmodSync } from 'node:fs';
import { join } from 'node:path';

const DB = 'e25aa700-fa55-4f51-8a6f-3a770bce5fea';
const what = process.argv[2] ?? 'supporters';
const KINDS = ['signup', 'coalition', 'story', 'contact', 'partner'];

let sql;
if (what === 'supporters') {
  sql = `SELECT email, zip, roles, consented_at, first_source, last_source, signups, created_at, updated_at
         FROM supporters WHERE consent = 1 AND unsubscribed_at IS NULL ORDER BY created_at`;
} else if (what === 'submissions' || KINDS.includes(what)) {
  sql = `SELECT id, kind, email, name, zip, consent, fields, page, source, country, status, created_at FROM submissions
         ${what === 'submissions' ? '' : `WHERE kind = '${what}'`} ORDER BY created_at`;
} else {
  console.error(`Unknown export "${what}". Use supporters, submissions, or one of: ${KINDS.join(', ')}.`);
  process.exit(1);
}

const out = execFileSync('npx', ['cf', 'd1', 'query', DB, '--sql', sql], { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 });
const rows = JSON.parse(out)[0]?.results ?? [];

// Flatten each submission's JSON fields into their own columns.
const flat = rows.map((r) => {
  const { fields, roles, ...rest } = r;
  const extra = fields ? JSON.parse(fields) : {};
  const list = roles ? JSON.parse(roles) : extra.roles;
  delete extra.roles;
  return { ...rest, ...(list ? { roles: list.join('; ') } : {}), ...extra };
});
const cols = [...new Set(flat.flatMap((r) => Object.keys(r)))];
const cell = (v) => {
  const s = v == null ? '' : String(v);
  // Quote everything; neutralize spreadsheet formulas in user-supplied text.
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};
const csv = [cols.map(cell).join(','), ...flat.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n') + '\n';

const dir = join(import.meta.dirname, '..', 'exports');
mkdirSync(dir, { recursive: true, mode: 0o700 });
const file = join(dir, `${what}-${new Date().toISOString().slice(0, 10)}.csv`);
writeFileSync(file, csv, { mode: 0o600 });
chmodSync(file, 0o600);
console.log(`${flat.length} rows written to ${file}`);
