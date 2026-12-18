import { env } from "cloudflare:workers";

export function allowedOrigin(origin: string): boolean {
	return (env.ALLOWED_ORIGINS as readonly string[]).includes(origin);
}

export function corsHeaders(origin: string | null): Record<string, string> {
	const h: Record<string, string> = {
		"access-control-allow-methods": "POST, OPTIONS",
		"access-control-allow-headers": "content-type",
		"access-control-max-age": "86400",
		vary: "origin",
	};
	if (origin && allowedOrigin(origin)) h["access-control-allow-origin"] = origin;
	return h;
}

export function json(data: unknown, status: number, headers: Record<string, string>): Response {
	return new Response(JSON.stringify(data), {
		status,
		headers: { ...headers, "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
	});
}

export function str(v: unknown): string {
	return typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "";
}

export function isRecord(v: unknown): v is Record<string, unknown> {
	return Boolean(v) && typeof v === "object" && !Array.isArray(v);
}

export async function readJsonObject(
	request: Request,
	maxBytes: number,
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; status: 400 | 413 }> {
	const raw = await request.text();
	if (raw.length > maxBytes) return { ok: false, status: 413 };
	try {
		const parsed: unknown = JSON.parse(raw);
		if (!isRecord(parsed)) return { ok: false, status: 400 };
		return { ok: true, body: parsed };
	} catch {
		return { ok: false, status: 400 };
	}
}
