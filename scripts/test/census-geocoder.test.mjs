import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { geocodeStreetAddress } from '../../src/lib/census-geocoder.ts';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function mockFetch(fn) {
  globalThis.fetch = fn;
}

describe('geocodeStreetAddress', () => {
  it('returns not_found without calling fetch when street or endpoint is empty', async () => {
    let called = false;
    mockFetch(async () => {
      called = true;
      return new Response('{}');
    });
    assert.deepEqual(await geocodeStreetAddress('   ', '73132', 'https://forms.osaidefense.org'), { kind: 'not_found' });
    assert.deepEqual(await geocodeStreetAddress('6500 NW Expressway', '73132', '  '), { kind: 'not_found' });
    assert.equal(called, false);
  });

  it('POSTs trimmed street and ZIP to /geocode and returns a validated match', async () => {
    let seenUrl = '';
    let seenInit = null;
    const match = {
      matchedAddress: '6500 NORTHWEST EXPY, OKLAHOMA CITY, OK, 73132',
      state: 'OK',
      cd: 'OK05',
      upper: 'State Senate District 40',
      lower: 'State House District 100',
    };
    mockFetch(async (url, init) => {
      seenUrl = String(url);
      seenInit = init;
      return new Response(JSON.stringify({ match }), { status: 200 });
    });

    const out = await geocodeStreetAddress('  6500 NW Expressway  ', '73132', 'https://forms.osaidefense.org///');
    assert.equal(seenUrl, 'https://forms.osaidefense.org/geocode');
    assert.equal(seenInit.method, 'POST');
    assert.deepEqual(JSON.parse(seenInit.body), { street: '6500 NW Expressway', zip: '73132' });
    assert.deepEqual(out, { kind: 'match', match });
  });

  it('returns not_found when the Worker responds with match: null', async () => {
    mockFetch(async () => new Response(JSON.stringify({ match: null }), { status: 200 }));
    assert.deepEqual(await geocodeStreetAddress('99999 Nowhere Ln', '73132', 'https://forms.osaidefense.org'), {
      kind: 'not_found',
    });
  });

  it('surfaces server validation and rate-limit messages for 400, 413 and 429', async () => {
    for (const [status, message] of [
      [400, 'Street address is too long.'],
      [413, 'That request is too long.'],
      [429, 'Too many address lookups. Please wait a minute and try again.'],
    ]) {
      mockFetch(async () => new Response(JSON.stringify({ message }), { status }));
      assert.deepEqual(await geocodeStreetAddress('6500 NW Expressway', '73132', 'https://forms.osaidefense.org'), {
        kind: 'error',
        message,
      });
    }
  });

  it('uses fallback error message for 502, malformed payloads, empty fields, and network failures', async () => {
    const cases = [
      () => Promise.resolve(new Response(JSON.stringify({ message: 'internal detail' }), { status: 502 })),
      () => Promise.resolve(new Response(JSON.stringify({ match: { matchedAddress: '', state: 'OK', cd: null, upper: null, lower: null } }), { status: 200 })),
      () => Promise.resolve(new Response(JSON.stringify({ match: { matchedAddress: '123 Main', state: '', cd: null, upper: null, lower: null } }), { status: 200 })),
      () => Promise.resolve(new Response('not json', { status: 200 })),
      () => Promise.reject(new Error('network down')),
    ];
    for (const fn of cases) {
      mockFetch(fn);
      const out = await geocodeStreetAddress('6500 NW Expressway', '73132', 'https://forms.osaidefense.org');
      assert.equal(out.kind, 'error');
      assert.match(out.message, /Census address lookup/);
      assert.doesNotMatch(out.message, /internal detail/);
    }
  });
});
