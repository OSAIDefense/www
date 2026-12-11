import { pillars, principles } from '../lib/site-content';

// The text lives in src/content/site/principles.json (editable at /admin).
export const fourPillars = pillars;
export const policyPrinciples = principles.map((p, i) => ({ n: i + 1, ...p }));
