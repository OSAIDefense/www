import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import sirv from 'sirv';

const {
  OSAI_WWW_URL,
  OSAI_FORUM_URL,
  OSAI_CHAT_URL,
  OSAI_ROCKET_URL,
  OSAI_CHAT_BACKEND_URL,
  OSAI_SSO_CLIENT_ID: clientId,
  OSAI_SSO_CLIENT_SECRET: clientSecret,
  OSAI_ADMIN_MM_ID: adminId,
  PORT = '8080',
} = process.env;

if (!clientId || !clientSecret) throw new Error('Website OAuth client credentials are required');

const origins = new Set();
for (const name of ['OSAI_WWW_URL', 'OSAI_FORUM_URL', 'OSAI_CHAT_URL', 'OSAI_ROCKET_URL']) {
  const value = process.env[name];
  if (name === 'OSAI_ROCKET_URL' && !value) continue;
  const url = value && URL.parse(value);
  if (!url || url.protocol !== 'https:' || url.origin !== value || origins.has(value)) {
    throw new Error(`${name} must be a distinct HTTPS origin without a trailing slash`);
  }
  origins.add(value);
}

const backend = OSAI_CHAT_BACKEND_URL && URL.parse(OSAI_CHAT_BACKEND_URL);
if (!backend || !['http:', 'https:'].includes(backend.protocol) || backend.origin !== OSAI_CHAT_BACKEND_URL) {
  throw new Error('OSAI_CHAT_BACKEND_URL must be an HTTP(S) origin without a trailing slash');
}
const callback = OSAI_WWW_URL + '/auth/osai/callback';
const key = createHash('sha256').update('osai-www-cookie-v1\0').update(clientSecret).digest();
const flowCookie = '__Secure-osai-flow';
const sessionCookie = '__Host-osai-session';
const sessionAge = 8 * 60 * 60;

function safeReturn(value) {
  if (!value || value.length > 2048 || /[\s\u0000-\u001f\u007f\\]/u.test(value)) return '/';
  const origin = value.match(/^https:\/\/[^/?#]+/u)?.[0];
  return origins.has(origin) ? value : '/';
}

function seal(name, data) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce).setAAD(Buffer.from(name));
  return Buffer.concat([nonce, cipher.update(JSON.stringify(data)), cipher.final(), cipher.getAuthTag()]).toString('base64url');
}

function open(req, name) {
  try {
    const encoded = req.headers.cookie?.split(/;\s*/u).find((part) => part.startsWith(name + '='))?.slice(name.length + 1);
    if (!encoded) return null;
    const value = Buffer.from(encoded, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', key, value.subarray(0, 12)).setAAD(Buffer.from(name));
    decipher.setAuthTag(value.subarray(-16));
    const data = JSON.parse(Buffer.concat([decipher.update(value.subarray(12, -16)), decipher.final()]));
    return data.expires > Date.now() ? data : null;
  } catch {
    return null;
  }
}

function cookie(name, value, age) {
  const path = name === flowCookie ? '/auth/osai' : '/';
  return `${name}=${value}; Path=${path}; Max-Age=${age}; Secure; HttpOnly; SameSite=Lax`;
}

function redirect(res, location, cookies = []) {
  res.setHeader('Set-Cookie', cookies);
  res.writeHead(302, { Location: location }).end();
}

async function chat(path, options) {
  const res = await fetch(new URL(path, OSAI_CHAT_BACKEND_URL), {
    ...options,
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error('Chat authentication request failed');
  return res;
}

function begin(url, res) {
  const state = randomBytes(32).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  const authorize = new URL('/oauth/authorize', OSAI_CHAT_URL);
  authorize.search = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: callback,
    state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
  });
  const flow = seal(flowCookie, { state, verifier, returnTo: safeReturn(url.searchParams.get('return')), expires: Date.now() + 600_000 });
  redirect(res, authorize.href, [cookie(flowCookie, flow, 600)]);
}

async function finish(req, url, res) {
  const flow = open(req, flowCookie);
  const expiredFlow = cookie(flowCookie, '', 0);
  const state = url.searchParams.get('state') ?? '';
  const code = url.searchParams.get('code');
  if (!flow || !code || !/^[\w-]{43}$/u.test(state) || !timingSafeEqual(Buffer.from(state), Buffer.from(flow.state))) {
    redirect(res, '/', [expiredFlow]);
    return;
  }
  try {
    const token = await (await chat('/oauth/access_token', {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'authorization_code', code, redirect_uri: callback,
        client_id: clientId, client_secret: clientSecret, code_verifier: flow.verifier,
      }),
    })).json();
    if (typeof token.access_token !== 'string' || !token.access_token) throw new Error('Missing access token');
    const headers = { Authorization: 'Bearer ' + token.access_token };
    let user;
    try {
      user = await (await chat('/api/v4/users/me', { headers })).json();
    } finally {
      await chat('/api/v4/users/logout', { method: 'POST', headers });
    }
    if (user.delete_at !== 0 || !user.id || !user.username) throw new Error('Inactive or missing Chat user');
    const session = seal(sessionCookie, { id: user.id, expires: Date.now() + sessionAge * 1000 });
    redirect(res, flow.returnTo, [expiredFlow, cookie(sessionCookie, session, sessionAge)]);
  } catch {
    redirect(res, flow.returnTo, [expiredFlow]);
  }
}

const profiles = new Map();
let cursor = 0;
let nextRefresh = 0;
let refresh;
async function profileFor(id) {
  if (Date.now() >= nextRefresh) {
    refresh ??= (async () => {
      const headers = { Authorization: 'Basic ' + Buffer.from(clientId + ':' + clientSecret).toString('base64') };
      const update = await (await chat('/plugins/org.osaidefense.sso/api/v1/profiles?since=' + cursor, { headers })).json();
      if (!Number.isSafeInteger(update.cursor) || update.cursor < cursor || !Array.isArray(update.users)) {
        throw new Error('Invalid Chat profile update');
      }
      for (const profile of update.users) profiles.set(profile.mm_user_id, profile);
      cursor = update.cursor;
      nextRefresh = Date.now() + 5000;
    })().finally(() => { refresh = undefined; });
    await refresh;
  }
  return profiles.get(id);
}

const dist = new URL('../dist/', import.meta.url);
const serve = sirv(fileURLToPath(dist), { etag: true });
const notFound = await readFile(new URL('404.html', dist));

createServer(async (req, res) => {
  const url = URL.parse(req.url, OSAI_WWW_URL);
  if (!url) return res.writeHead(400).end();
  if (!url.pathname.startsWith('/auth/osai/')) {
    serve(req, res, () => res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }).end(notFound));
    return;
  }

  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (req.method !== 'GET') {
    res.writeHead(405, { Allow: 'GET' }).end();
    return;
  }
  try {
    switch (url.pathname) {
      case '/auth/osai/login':
        return begin(url, res);
      case '/auth/osai/callback':
        return await finish(req, url, res);
      case '/auth/osai/logout':
        return redirect(res, safeReturn(url.searchParams.get('return')), [cookie(sessionCookie, '', 0), cookie(flowCookie, '', 0)]);
      case '/auth/osai/session': {
        const session = open(req, sessionCookie);
        const profile = session ? await profileFor(session.id) : null;
        const user = profile?.active ? {
          username: profile.username,
          display_name: profile.display_name,
          admin: session.id === adminId,
        } : null;
        return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ user }));
      }
      default:
        return res.writeHead(404).end();
    }
  } catch {
    return res.writeHead(503).end();
  }
}).listen(Number(PORT), '127.0.0.1');
