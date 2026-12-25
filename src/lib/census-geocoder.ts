export interface CensusAddressMatch {
  matchedAddress: string;
  state: string;
  cd: string | null;
  upper: string | null;
  lower: string | null;
}

export type GeocodeResult =
  | { kind: 'match'; match: CensusAddressMatch }
  | { kind: 'not_found' }
  | { kind: 'error'; message: string };

const TIMEOUT_MS = 14_000;
const FALLBACK_ERROR = 'The Census address lookup didn’t respond right now. Please try again, or use the official tools below.';

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function isAddressMatch(v: unknown): v is CensusAddressMatch {
  return (
    isRecord(v) &&
    typeof v.matchedAddress === 'string' &&
    v.matchedAddress.trim().length > 0 &&
    typeof v.state === 'string' &&
    v.state.trim().length > 0 &&
    (v.cd === null || typeof v.cd === 'string') &&
    (v.upper === null || typeof v.upper === 'string') &&
    (v.lower === null || typeof v.lower === 'string')
  );
}

export async function geocodeStreetAddress(
  rawStreet: string,
  zip: string,
  endpoint: string,
): Promise<GeocodeResult> {
  const street = rawStreet.trim();
  const base = endpoint.trim().replace(/\/+$/, '');
  if (!street || !base) return { kind: 'not_found' };

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${base}/geocode`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ street, zip }),
      signal: controller.signal,
    });

    const parsed: unknown = await res.json().catch(() => null);
    const body = isRecord(parsed) ? parsed : {};
    const serverMessage = typeof body.message === 'string' && body.message.trim() ? body.message : undefined;

    if (!res.ok) {
      const showServer = res.status === 400 || res.status === 413 || res.status === 429;
      return { kind: 'error', message: showServer ? (serverMessage ?? FALLBACK_ERROR) : FALLBACK_ERROR };
    }

    if (body.match === null) return { kind: 'not_found' };
    if (isAddressMatch(body.match)) return { kind: 'match', match: body.match };
    return { kind: 'error', message: FALLBACK_ERROR };
  } catch {
    return { kind: 'error', message: FALLBACK_ERROR };
  } finally {
    globalThis.clearTimeout(timer);
  }
}
