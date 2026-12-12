import { parseCensusGeographies, type CensusAddressMatch } from '../../scripts/lib/state-officials.mjs';

const GEOCODER_BASE = 'https://geocoding.geo.census.gov/geocoder/geographies';
const TIMEOUT_MS = 12_000;

let seq = 0;

function jsonp(url: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const cbName = `__osaiCensusCb_${++seq}_${Date.now()}`;
    const win = window as unknown as Record<string, unknown>;
    const script = document.createElement('script');
    let settled = false;

    const cleanup = () => {
      if (timer) clearTimeout(timer);
      delete win[cbName];
      script.remove();
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Census geocoder timed out'));
    }, TIMEOUT_MS);

    win[cbName] = (payload: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(payload);
    };

    script.async = true;
    script.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Census geocoder request failed'));
    };
    script.src = `${url}&format=jsonp&callback=${cbName}`;
    document.head.appendChild(script);
  });
}

async function queryAddress(street: string, zip: string): Promise<CensusAddressMatch | null> {
  const qs = new URLSearchParams({
    street,
    zip,
    benchmark: 'Public_AR_Current',
    vintage: 'ACS2025_Current',
  });
  return parseCensusGeographies(await jsonp(`${GEOCODER_BASE}/address?${qs}`));
}

async function queryOneLine(address: string): Promise<CensusAddressMatch | null> {
  const qs = new URLSearchParams({
    address,
    benchmark: 'Public_AR_Current',
    vintage: 'ACS2025_Current',
  });
  return parseCensusGeographies(await jsonp(`${GEOCODER_BASE}/onelineaddress?${qs}`));
}

/**
 * Resolve a street address + 5-digit ZIP code directly against the public
 * U.S. Census Bureau Geocoder (keyless, JSONP) to pinpoint exact congressional
 * and state legislative districts when a ZIP code splits across districts.
 */
export async function geocodeStreetAddress(rawStreet: string, zip: string): Promise<CensusAddressMatch | null> {
  const street = rawStreet.trim();
  if (!street) return null;

  // If the user typed a full address with city/state (contains a comma), use onelineaddress directly.
  if (street.includes(',')) {
    const withZip = /\b\d{5}\b/.test(street) ? street : `${street} ${zip}`;
    return queryOneLine(withZip);
  }

  // Otherwise try structured `street + zip`, falling back to `onelineaddress` if needed.
  const direct = await queryAddress(street, zip);
  if (direct) return direct;
  return queryOneLine(`${street}, ${zip}`);
}
