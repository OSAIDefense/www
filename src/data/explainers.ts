import { explainers as data } from '../lib/site-content';

/**
 * Plain-English first, technical second. Each answer carries a claim
 * label so readers can tell facts from arguments.
 */
import type { ClaimKind } from './claim-labels';
export type { ClaimKind } from './claim-labels';

export interface Explainer {
  id: string;
  q: string;
  short: string;
  plain: { kind: ClaimKind; text: string }[];
  technical?: string;
  sources?: { label: string; url: string }[];
}

// The text lives in src/content/site/explainers.json (editable at /admin).
export const explainers: Explainer[] = data;
