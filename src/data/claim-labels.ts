/**
 * Kinds of claim the explainers label, and the label each shows.
 * No imports on purpose: the Explainers island ships this to the browser.
 */
export type ClaimKind = 'fact' | 'research' | 'argument' | 'prediction' | 'hypothetical' | 'position';

export const CLAIM_LABEL: Record<ClaimKind, string> = {
  fact: 'Fact',
  research: 'Research finding',
  argument: 'Our argument',
  prediction: 'Prediction',
  hypothetical: 'Hypothetical',
  position: 'OSAI Defense position',
};
