import { env } from "cloudflare:workers";
import { allowedOrigin, isRecord, json, readJsonObject, str } from "./http.ts";

const GEOCODER_BASE = "https://geocoding.geo.census.gov/geocoder/geographies";
const BENCHMARK = "Public_AR_Current";
const VINTAGE = "ACS2025_Current";
const TOTAL_TIMEOUT_MS = 10_000;
const FIRST_ATTEMPT_TIMEOUT_MS = 6_000;
const MAX_BODY = 1024;
const MAX_STREET = 200;
const UA = { "user-agent": "osaidefense-forms (+https://osaidefense.org)" };

const FIPS_TO_STATE: Record<string, string> = {
	"01": "AL", "02": "AK", "04": "AZ", "05": "AR", "06": "CA", "08": "CO", "09": "CT", "10": "DE", "11": "DC",
	"12": "FL", "13": "GA", "15": "HI", "16": "ID", "17": "IL", "18": "IN", "19": "IA", "20": "KS", "21": "KY",
	"22": "LA", "23": "ME", "24": "MD", "25": "MA", "26": "MI", "27": "MN", "28": "MS", "29": "MO", "30": "MT",
	"31": "NE", "32": "NV", "33": "NH", "34": "NJ", "35": "NM", "36": "NY", "37": "NC", "38": "ND", "39": "OH",
	"40": "OK", "41": "OR", "42": "PA", "44": "RI", "45": "SC", "46": "SD", "47": "TN", "48": "TX", "49": "UT",
	"50": "VT", "51": "VA", "53": "WA", "54": "WV", "55": "WI", "56": "WY", "60": "AS", "66": "GU", "69": "MP",
	"72": "PR", "78": "VI",
};
const STATE_CODES = new Set(Object.values(FIPS_TO_STATE));

export interface GeocodeMatch {
	matchedAddress: string;
	state: string;
	cd: string | null;
	upper: string | null;
	lower: string | null;
}

class UpstreamError extends Error {
	readonly reason: string;
	constructor(reason: string) {
		super(reason);
		this.reason = reason;
	}
}

export async function handleGeocode(request: Request, cors: Record<string, string>): Promise<Response> {
	if (request.method !== "POST") return json({ message: "Use POST." }, 405, cors);
	const origin = request.headers.get("origin");
	if (!origin || !allowedOrigin(origin)) {
		return json({ message: "This service only accepts requests from OSAIDefense.org." }, 403, cors);
	}

	const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
	const { success } = await env.GEOCODE_RATE_LIMITER.limit({ key: ip });
	if (!success) return json({ message: "Too many address lookups. Please wait a minute and try again." }, 429, cors);

	const parsed = await readJsonObject(request, MAX_BODY);
	if (!parsed.ok) {
		return json(
			{ message: parsed.status === 413 ? "That request is too long." : "We could not read that request." },
			parsed.status,
			cors,
		);
	}

	const street = str(parsed.body.street);
	const zip = str(parsed.body.zip);
	if (!street) return json({ message: "Street address is required." }, 400, cors);
	if (street.length > MAX_STREET) return json({ message: "Street address is too long." }, 400, cors);
	if (!/^\d{5}$/.test(zip)) return json({ message: "ZIP code should be five digits." }, 400, cors);

	try {
		const match = await lookupCensus(street, zip);
		return json({ match }, 200, cors);
	} catch (err) {
		const reason = err instanceof UpstreamError ? err.reason : "unexpected_error";
		console.error("geocode upstream failed", reason);
		return json({ message: "The Census address lookup didn’t respond right now. Please try again." }, 502, cors);
	}
}

async function lookupCensus(street: string, zip: string): Promise<GeocodeMatch | null> {
	const deadline = Date.now() + TOTAL_TIMEOUT_MS;
	if (street.includes(",")) {
		const trailingZip = street.match(/(?:,\s*|\b([A-Za-z]{2}),?\s+)\d{5}(?:-\d{4})?\s*$/);
		const hasTrailingZip = Boolean(trailingZip && (!trailingZip[1] || STATE_CODES.has(trailingZip[1].toUpperCase())));
		const withZip = hasTrailingZip ? street : `${street} ${zip}`;
		return queryCensus("onelineaddress", { address: withZip }, TOTAL_TIMEOUT_MS);
	}
	const direct = await queryCensus("address", { street, zip }, FIRST_ATTEMPT_TIMEOUT_MS);
	if (direct) return direct;
	const left = deadline - Date.now();
	if (left <= 0) throw new UpstreamError("timeout");
	return queryCensus("onelineaddress", { address: `${street}, ${zip}` }, left);
}

async function queryCensus(
	endpoint: "address" | "onelineaddress",
	params: Record<string, string>,
	timeoutMs: number,
): Promise<GeocodeMatch | null> {
	const qs = new URLSearchParams({
		...params,
		benchmark: BENCHMARK,
		vintage: VINTAGE,
		format: "json",
	});
	const payload = await fetchCensus(`${GEOCODER_BASE}/${endpoint}?${qs.toString()}`, timeoutMs);
	return parseCensusGeographies(payload);
}

async function fetchCensus(url: string, timeoutMs: number): Promise<unknown> {
	let res: Response;
	try {
		res = await fetch(url, {
			headers: UA,
			signal: AbortSignal.timeout(Math.max(1, timeoutMs)),
		});
	} catch (err) {
		const isTimeout = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
		throw new UpstreamError(isTimeout ? "timeout" : "network_error");
	}
	if (!res.ok) {
		await res.body?.cancel().catch(() => {});
		throw new UpstreamError(`http_${res.status}`);
	}
	try {
		return await res.json();
	} catch {
		throw new UpstreamError("invalid_json");
	}
}

function strField(rec: Record<string, unknown> | undefined, key: string): string | undefined {
	const v = rec?.[key];
	return typeof v === "string" ? v : undefined;
}

function firstRecord(v: unknown): Record<string, unknown> | undefined {
	return Array.isArray(v) && isRecord(v[0]) ? v[0] : undefined;
}

function cleanText(s: string | undefined): string {
	return String(s ?? "").replace(/\s+/g, " ").trim();
}

function parseCensusGeographies(payload: unknown): GeocodeMatch | null {
	if (!isRecord(payload) || !isRecord(payload.result) || !Array.isArray(payload.result.addressMatches)) {
		throw new UpstreamError("bad_payload");
	}
	const match = firstRecord(payload.result.addressMatches);
	if (!match) return null;

	const matchedAddress = cleanText(strField(match, "matchedAddress"));
	if (!matchedAddress) return null;

	const geos = isRecord(match.geographies) ? match.geographies : {};
	const keys = Object.keys(geos);

	const cdKey = keys.find((k) => /Congressional Districts/i.test(k));
	const upKey = keys.find((k) => /State Legislative Districts\s*-\s*Upper/i.test(k));
	const loKey = keys.find((k) => /State Legislative Districts\s*-\s*Lower/i.test(k));

	const stateRec = firstRecord(geos.States);
	const cdRec = cdKey ? firstRecord(geos[cdKey]) : undefined;
	const upRec = upKey ? firstRecord(geos[upKey]) : undefined;
	const loRec = loKey ? firstRecord(geos[loKey]) : undefined;

	const cdGeoid = strField(cdRec, "GEOID");
	const stateFips =
		strField(stateRec, "STATE") ||
		strField(cdRec, "STATE") ||
		strField(upRec, "STATE") ||
		strField(loRec, "STATE") ||
		cdGeoid?.slice(0, 2);
	const state = cleanText(strField(stateRec, "STUSAB")) || (stateFips ? FIPS_TO_STATE[stateFips] : "");
	if (!state) return null;

	let cd: string | null = null;
	if (cdGeoid && cdGeoid.length >= 4) {
		let dist = cdGeoid.slice(2);
		if (dist === "98" || dist === "ZZ") dist = "00";
		cd = `${state}${dist}`;
	}

	const upName = strField(upRec, "NAME");
	const loName = strField(loRec, "NAME");
	const upper = upName && !/not defined/i.test(upName) ? cleanText(upName) : null;
	const lower = loName && !/not defined/i.test(loName) ? cleanText(loName) : null;

	return { matchedAddress, state, cd, upper, lower };
}
