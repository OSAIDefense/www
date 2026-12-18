import { exports, env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

const SITE = "https://osaidefense.org";
let n = 0;

/** Each call uses its own visitor address so the per-visitor rate limit doesn't interfere. */
function submit(kind: string, body: unknown, init: { origin?: string | null; ip?: string } = {}) {
	const headers: Record<string, string> = { "content-type": "application/json", "cf-connecting-ip": init.ip ?? `203.0.113.${++n}` };
	if (init.origin !== null) headers.origin = init.origin ?? SITE;
	return exports.default.fetch(`https://forms.osaidefense.org/submit/${kind}`, {
		method: "POST",
		headers,
		body: typeof body === "string" ? body : JSON.stringify(body),
	});
}

const rows = (sql: string, ...args: unknown[]) => env.DB.prepare(sql).bind(...args).all().then((r) => r.results as Record<string, unknown>[]);

describe("forms service", () => {
	it("answers a health check", async () => {
		const res = await exports.default.fetch("https://forms.osaidefense.org/");
		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({ ok: true });
	});

	it("stores a sign-up and adds it to the mailing list", async () => {
		const res = await submit("signup", { email: "Ada@Example.org ", zip: "43215", roles: ["Developer", "Small business owner"], consent: "yes", source: "footer", page: "/" });
		expect(res.status).toBe(200);
		expect(res.headers.get("access-control-allow-origin")).toBe(SITE);
		const [sub] = await rows("SELECT * FROM submissions WHERE email = ?", "ada@example.org");
		expect(sub).toMatchObject({ kind: "signup", zip: "43215", consent: 1, source: "footer", page: "/" });
		expect(JSON.parse(String(sub.fields))).toEqual({ roles: ["Developer", "Small business owner"] });
		const [sup] = await rows("SELECT * FROM supporters WHERE email = ?", "ada@example.org");
		expect(sup).toMatchObject({ zip: "43215", signups: 1, first_source: "footer" });
		expect(JSON.parse(String(sup.roles))).toEqual(["Developer", "Small business owner"]);
	});

	it("keeps one mailing-list row per email when someone signs up twice", async () => {
		await submit("signup", { email: "twice@example.org", consent: "yes", source: "footer" });
		await submit("signup", { email: "twice@example.org", zip: "10001", consent: "yes", source: "join" });
		const list = await rows("SELECT * FROM supporters WHERE email = ?", "twice@example.org");
		expect(list).toHaveLength(1);
		expect(list[0]).toMatchObject({ signups: 2, zip: "10001", first_source: "footer", last_source: "join" });
		expect(await rows("SELECT id FROM submissions WHERE email = ?", "twice@example.org")).toHaveLength(2);
	});

	it("stores coalition, story and contact submissions", async () => {
		for (const [kind, body] of [
			["coalition", { organization: "Acme Co", orgType: "Small or local business", name: "Pat", email: "pat@acme.test", website: "acme.test", consent: "yes" }],
			["story", { name: "Sam", email: "sam@example.org", story: "Open models let my shop compete.", consent: "yes" }],
			["contact", { name: "Lee", email: "lee@example.org", topic: "Press and media", message: "Interview request." }],
		] as const) {
			const res = await submit(kind, body);
			expect(res.status, kind).toBe(200);
		}
		const [co] = await rows("SELECT fields FROM submissions WHERE kind = 'coalition'");
		expect(JSON.parse(String(co.fields))).toMatchObject({ organization: "Acme Co", website: "https://acme.test" });
		expect(await rows("SELECT email FROM supporters WHERE email IN ('pat@acme.test','sam@example.org','lee@example.org')")).toHaveLength(0);
	});

	it("rejects missing required fields, bad emails and missing consent", async () => {
		expect((await submit("signup", { email: "not-an-email", consent: "yes" })).status).toBe(400);
		expect((await submit("signup", { email: "ok@example.org" })).status).toBe(400);
		expect((await submit("contact", { name: "A", email: "a@example.org", topic: "General question" })).status).toBe(400);
		const res = await submit("signup", { email: "ok@example.org", zip: "123", consent: "yes" });
		expect(await res.json()).toMatchObject({ message: "ZIP code should be five digits." });
	});

	it("drops fields the form doesn't have", async () => {
		await submit("contact", { name: "Eve", email: "eve@example.org", topic: "General question", message: "Hi", isAdmin: true, status: "reviewed" });
		const [row] = await rows("SELECT fields, status FROM submissions WHERE email = ?", "eve@example.org");
		expect(row.status).toBe("new");
		expect(JSON.parse(String(row.fields))).toEqual({ topic: "General question", message: "Hi" });
	});

	it("quietly discards honeypot submissions", async () => {
		const res = await submit("signup", { email: "bot@example.org", consent: "yes", website_url: "http://spam" });
		expect(res.status).toBe(200);
		expect(await rows("SELECT id FROM submissions WHERE email = ?", "bot@example.org")).toHaveLength(0);
	});

	describe("forum sign-ups", () => {
		const forum = (body: unknown, key: string | null = "test-forum-key") =>
			exports.default.fetch("https://forms.osaidefense.org/forum-signup", {
				method: "POST",
				headers: { "content-type": "application/json", ...(key === null ? {} : { authorization: `Bearer ${key}` }) },
				body: JSON.stringify(body),
			});

		it("adds someone who asked for updates", async () => {
			expect((await forum({ email: "Member@Example.org" })).status).toBe(200);
			expect((await rows("SELECT * FROM supporters WHERE email = ?", "member@example.org"))[0]).toMatchObject({ first_source: "forum", consent: 1, signups: 1 });
		});

		it("keeps what a supporter already told us on the website", async () => {
			await submit("signup", { email: "both@example.org", zip: "43215", roles: ["Developer"], consent: "yes", source: "join" });
			await forum({ email: "both@example.org" });
			const list = await rows("SELECT * FROM supporters WHERE email = ?", "both@example.org");
			expect(list).toHaveLength(1);
			expect(list[0]).toMatchObject({ zip: "43215", roles: '["Developer"]', first_source: "join", last_source: "forum", signups: 2 });
		});

		it("refuses a missing or wrong key, and bad emails", async () => {
			expect((await forum({ email: "no@example.org" }, null)).status).toBe(401);
			expect((await forum({ email: "no@example.org" }, "wrong")).status).toBe(401);
			expect((await forum({ email: "nope" })).status).toBe(400);
			expect((await forum(null)).status).toBe(400);
			expect(await rows("SELECT email FROM supporters WHERE email = ?", "no@example.org")).toHaveLength(0);
		});
	});

	it("emails the team about messages, but not about sign-ups", async () => {
		const send = vi.spyOn(env.EMAIL, "send").mockResolvedValue({ messageId: "test" });
		await submit("signup", { email: "quiet@example.org", consent: "yes" });
		expect(send).not.toHaveBeenCalled();
		const res = await submit("contact", { name: "Lee", email: "lee2@example.org", topic: "Press\nand media", message: "Interview request." });
		expect(res.status).toBe(200);
		await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
		expect(send.mock.calls[0][0]).toMatchObject({ to: "team@example.org", replyTo: "lee2@example.org", subject: "New contact message: Press and media" });
		expect((send.mock.calls[0][0] as { text: string }).text).toContain("Interview request.");
		send.mockRestore();
	});

	it("still accepts a message when the alert fails", async () => {
		const send = vi.spyOn(env.EMAIL, "send").mockRejectedValue(new Error("down"));
		const res = await submit("contact", { name: "Lee", email: "lee3@example.org", topic: "Other", message: "Hello." });
		expect(res.status).toBe(200);
		expect(await rows("SELECT id FROM submissions WHERE email = ?", "lee3@example.org")).toHaveLength(1);
		send.mockRestore();
	});

	it("refuses other websites", async () => {
		const res = await submit("signup", { email: "x@example.org", consent: "yes" }, { origin: "https://evil.example" });
		expect(res.status).toBe(403);
		expect(res.headers.get("access-control-allow-origin")).toBeNull();
	});

	it("rejects unknown forms, wrong methods and unreadable bodies", async () => {
		expect((await submit("admin", { email: "a@example.org" })).status).toBe(404);
		expect((await exports.default.fetch("https://forms.osaidefense.org/submit/signup")).status).toBe(405);
		expect((await submit("signup", "{not json")).status).toBe(400);
		expect((await submit("signup", { email: "a@example.org", consent: "yes", story: "x".repeat(40000) })).status).toBe(413);
	});

	it("limits each visitor to five submissions a minute", async () => {
		const statuses = [];
		for (let i = 0; i < 7; i++) statuses.push((await submit("signup", { email: `burst${i}@example.org`, consent: "yes" }, { ip: "198.51.100.7" })).status);
		expect(statuses.slice(0, 5)).toEqual([200, 200, 200, 200, 200]);
		expect(statuses.slice(5)).toEqual([429, 429]);
	});

	it("answers browser preflight checks", async () => {
		const res = await exports.default.fetch("https://forms.osaidefense.org/submit/signup", { method: "OPTIONS", headers: { origin: SITE } });
		expect(res.status).toBe(204);
		expect(res.headers.get("access-control-allow-methods")).toContain("POST");
	});

	describe("address geocode relay", () => {
		const geocode = (body: unknown, init: { origin?: string | null; ip?: string; method?: string } = {}) => {
			const headers: Record<string, string> = { "content-type": "application/json", "cf-connecting-ip": init.ip ?? `203.0.113.${++n}` };
			if (init.origin !== null) headers.origin = init.origin ?? SITE;
			const method = init.method ?? "POST";
			return exports.default.fetch("https://forms.osaidefense.org/geocode", {
				method,
				headers,
				...(method === "POST" ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {}),
			});
		};

		const okCensusResponse = {
			result: {
				addressMatches: [
					{
						matchedAddress: "6500 NORTHWEST EXPY, OKLAHOMA CITY, OK, 73132",
						geographies: {
							States: [{ STATE: "40", STUSAB: "OK" }],
							"119th Congressional Districts": [{ GEOID: "4005", STATE: "40", NAME: "Congressional District 5" }],
							"2024 State Legislative Districts - Upper": [{ STATE: "40", NAME: "State Senate District 40" }],
							"2024 State Legislative Districts - Lower": [{ STATE: "40", NAME: "State House District 100" }],
						},
					},
				],
			},
		};

		const jsonRes = (data: unknown, status = 200) => () =>
			Promise.resolve(new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } }));

		const urlOf = (arg: unknown) => (typeof arg === "string" ? arg : arg instanceof URL ? arg.href : arg instanceof Request ? arg.url : "");

		afterEach(() => {
			vi.restoreAllMocks();
		});

		it("relays a street address and ZIP to Census and returns only matched districts", async () => {
			const spy = vi.spyOn(globalThis, "fetch").mockImplementationOnce(jsonRes(okCensusResponse));
			const res = await geocode({ street: "6500 NW Expressway", zip: "73132" });
			expect(res.status).toBe(200);
			expect(res.headers.get("access-control-allow-origin")).toBe(SITE);
			expect(res.headers.get("cache-control")).toBe("no-store");
			expect(await res.json()).toEqual({
				match: {
					matchedAddress: "6500 NORTHWEST EXPY, OKLAHOMA CITY, OK, 73132",
					state: "OK",
					cd: "OK05",
					upper: "State Senate District 40",
					lower: "State House District 100",
				},
			});
			expect(spy).toHaveBeenCalledOnce();
			const calledUrl = urlOf(spy.mock.calls[0][0]);
			expect(calledUrl).toContain("https://geocoding.geo.census.gov/geocoder/geographies/address?");
			expect(calledUrl).toContain("vintage=ACS2025_Current");
			expect(calledUrl).toContain("format=json");
			expect(await rows("SELECT id FROM submissions WHERE zip = '73132'")).toHaveLength(0);
		});

		it("falls back to onelineaddress when structured lookup returns no matches", async () => {
			const spy = vi
				.spyOn(globalThis, "fetch")
				.mockImplementationOnce(jsonRes({ result: { addressMatches: [] } }))
				.mockImplementationOnce(jsonRes(okCensusResponse));
			const res = await geocode({ street: "6500 NW Expressway", zip: "73132" });
			expect(res.status).toBe(200);
			expect((await res.json()) as { match: { cd: string } }).toMatchObject({ match: { cd: "OK05" } });
			expect(spy).toHaveBeenCalledTimes(2);
			expect(urlOf(spy.mock.calls[1][0])).toContain("/onelineaddress?");
		});

		it("uses onelineaddress directly with comma inputs and appends ZIP unless already trailing", async () => {
			const spy = vi
				.spyOn(globalThis, "fetch")
				.mockImplementationOnce(jsonRes(okCensusResponse))
				.mockImplementationOnce(jsonRes(okCensusResponse))
				.mockImplementationOnce(jsonRes(okCensusResponse))
				.mockImplementationOnce(jsonRes(okCensusResponse))
				.mockImplementationOnce(jsonRes(okCensusResponse));

			expect((await geocode({ street: "6500 NW Expressway, Oklahoma City, OK", zip: "73132" })).status).toBe(200);
			expect(new URL(urlOf(spy.mock.calls[0][0])).searchParams.get("address")).toBe("6500 NW Expressway, Oklahoma City, OK 73132");

			expect((await geocode({ street: "10000 Santa Monica Blvd, Apt 101", zip: "90067" })).status).toBe(200);
			expect(new URL(urlOf(spy.mock.calls[1][0])).searchParams.get("address")).toBe("10000 Santa Monica Blvd, Apt 101 90067");

			expect((await geocode({ street: "6500 NW Expressway, Suite 10001", zip: "73132" })).status).toBe(200);
			expect(new URL(urlOf(spy.mock.calls[2][0])).searchParams.get("address")).toBe("6500 NW Expressway, Suite 10001 73132");

			expect((await geocode({ street: "123 Main St, Rm 10001", zip: "73132" })).status).toBe(200);
			expect(new URL(urlOf(spy.mock.calls[3][0])).searchParams.get("address")).toBe("123 Main St, Rm 10001 73132");

			expect((await geocode({ street: "6500 NW Expressway, Oklahoma City, OK 73132", zip: "73132" })).status).toBe(200);
			expect(new URL(urlOf(spy.mock.calls[4][0])).searchParams.get("address")).toBe("6500 NW Expressway, Oklahoma City, OK 73132");
		});

		it("returns match: null when Census finds no address match", async () => {
			vi.spyOn(globalThis, "fetch")
				.mockImplementationOnce(jsonRes({ result: { addressMatches: [] } }))
				.mockImplementationOnce(jsonRes({ result: { addressMatches: [] } }));
			const res = await geocode({ street: "99999 Nowhere Ln", zip: "73132" });
			expect(res.status).toBe(200);
			expect(await res.json()).toEqual({ match: null });
		});

		it("normalizes DC/ZZ delegates, FIPS state fallback, and undefined chambers", async () => {
			const edgeCensusResponse = {
				result: {
					addressMatches: [
						{
							matchedAddress: "901 G ST NW, WASHINGTON, DC, 20001",
							geographies: {
								States: [{ STATE: "11", STUSAB: "" }],
								"119th Congressional Districts": [{ GEOID: "11ZZ", STATE: "11", NAME: "Congressional Districts not defined" }],
								"2024 State Legislative Districts - Upper": [{ STATE: "11", NAME: "Ward 2" }],
								"2024 State Legislative Districts - Lower": [{ STATE: "11", NAME: "State Legislative Districts not defined" }],
							},
						},
					],
				},
			};
			vi.spyOn(globalThis, "fetch").mockImplementationOnce(jsonRes(edgeCensusResponse));
			const res = await geocode({ street: "901 G St NW", zip: "20001" });
			expect(res.status).toBe(200);
			expect(await res.json()).toEqual({
				match: {
					matchedAddress: "901 G ST NW, WASHINGTON, DC, 20001",
					state: "DC",
					cd: "DC00",
					upper: "Ward 2",
					lower: null,
				},
			});
		});

		it("accepts a trailing slash on /geocode/ and answers preflight checks", async () => {
			vi.spyOn(globalThis, "fetch").mockImplementationOnce(jsonRes(okCensusResponse));
			const preflight = await exports.default.fetch("https://forms.osaidefense.org/geocode", { method: "OPTIONS", headers: { origin: SITE } });
			expect(preflight.status).toBe(204);
			expect(preflight.headers.get("access-control-allow-origin")).toBe(SITE);
			expect(preflight.headers.get("access-control-allow-methods")).toContain("POST");

			const res = await exports.default.fetch("https://forms.osaidefense.org/geocode/", {
				method: "POST",
				headers: { "content-type": "application/json", origin: SITE, "cf-connecting-ip": `203.0.113.${++n}` },
				body: JSON.stringify({ street: "6500 NW Expressway", zip: "73132" }),
			});
			expect(res.status).toBe(200);
		});

		it("returns 502 on upstream HTTP, JSON, payload, or network errors without logging PII", async () => {
			vi.spyOn(globalThis, "fetch")
				.mockImplementationOnce(() => Promise.resolve(new Response("upstream error", { status: 503 })))
				.mockImplementationOnce(() => Promise.resolve(new Response("not json", { status: 200 })))
				.mockImplementationOnce(jsonRes({ errors: ["Benchmark not found"] }))
				.mockImplementationOnce(() =>
					Promise.reject(new Error("fetch failed for https://geocoding.geo.census.gov/?street=6500+NW+Expressway&zip=73132")),
				);
			const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
			expect((await geocode({ street: "6500 NW Expressway", zip: "73132" })).status).toBe(502);
			expect((await geocode({ street: "6500 NW Expressway", zip: "73132" })).status).toBe(502);
			expect((await geocode({ street: "6500 NW Expressway", zip: "73132" })).status).toBe(502);
			expect((await geocode({ street: "6500 NW Expressway", zip: "73132" })).status).toBe(502);

			const logged = errSpy.mock.calls.flat().join(" ");
			expect(logged).toContain("http_503");
			expect(logged).toContain("invalid_json");
			expect(logged).toContain("bad_payload");
			expect(logged).toContain("network_error");
			expect(logged).not.toContain("6500");
			expect(logged).not.toContain("73132");
			expect(logged).not.toContain("geocoding.geo.census.gov");
		});

		it("validates method, origin, JSON body, street and ZIP", async () => {
			expect((await geocode({}, { method: "GET" })).status).toBe(405);
			const missingOrigin = await geocode({ street: "6500 NW Expressway", zip: "73132" }, { origin: null });
			expect(missingOrigin.status).toBe(403);
			const badOrigin = await geocode({ street: "6500 NW Expressway", zip: "73132" }, { origin: "https://evil.example" });
			expect(badOrigin.status).toBe(403);
			expect(badOrigin.headers.get("access-control-allow-origin")).toBeNull();
			expect((await geocode("{not json")).status).toBe(400);
			expect((await geocode("null")).status).toBe(400);
			expect((await geocode("[]")).status).toBe(400);
			expect((await geocode({ street: "", zip: "73132" })).status).toBe(400);
			expect((await geocode({ street: "x".repeat(201), zip: "73132" })).status).toBe(400);
			expect((await geocode({ street: "6500 NW Expressway", zip: "7313" })).status).toBe(400);
			expect((await geocode({ street: "x".repeat(1200), zip: "73132" })).status).toBe(413);
		});

		it("rate-limits geocode separately from form submissions at 20 per minute", async () => {
			vi.spyOn(globalThis, "fetch").mockImplementation(() =>
				Promise.resolve(new Response(JSON.stringify(okCensusResponse), { status: 200 })),
			);
			const ip = "198.51.100.88";
			const statuses: number[] = [];
			for (let i = 0; i < 22; i++) statuses.push((await geocode({ street: "6500 NW Expressway", zip: "73132" }, { ip })).status);
			expect(statuses.slice(0, 20).every((s) => s === 200)).toBe(true);
			expect(statuses.slice(20)).toEqual([429, 429]);
			expect((await submit("signup", { email: "after-geo@example.org", consent: "yes" }, { ip })).status).toBe(200);
		});
	});
});
