import { explainers as data } from '../lib/site-content';

/**
 * Plain-English first, technical second. Each answer carries a claim
 * label so readers can tell facts from arguments.
 */
export type ClaimKind = 'fact' | 'research' | 'argument' | 'prediction' | 'hypothetical' | 'position';

/** The label each kind of claim shows (the explainers, and llms-full.txt). */
export const CLAIM_LABEL: Record<ClaimKind, string> = {
  fact: 'Fact',
  research: 'Research finding',
  argument: 'Our argument',
  prediction: 'Prediction',
  hypothetical: 'Hypothetical',
  position: 'OSAI Defense position',
};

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
