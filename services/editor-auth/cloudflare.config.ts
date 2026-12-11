import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	accountId: "158870989b06ec5d32a2b306d1b6379a",
	worker: {
		name: "osaidefense-editor-auth",
		// The date and flag the package is released for. Change them only if its release notes say so.
		compatibilityDate: "2026-10-01",
		compatibilityFlags: ["nodejs_compat"],
		entrypoint,
		domains: ["editor.osaidefense.org"],
		// Reachable at the custom domain only.
		workersDev: false,
		previewUrls: false,
		observability: { enabled: true },
		exports: {
			AdditionsDurableObject: exports.durableObject({ storage: "sqlite" }),
		},
		env: {
			DURABLE_OBJECT: bindings.durableObject({
				worker: "osaidefense-editor-auth",
				exportName: "AdditionsDurableObject",
			}),
			// Unlocks the setup wizard and protects stored data. Kept out of the repo; uploaded with `npm run deploy`.
			ADMIN_SECRET: bindings.secret(),
		},
	},
});
