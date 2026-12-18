export interface StageInfo {
  label: string;
  tone: string;
  order: number;
}
export declare const STAGE: Record<string, StageInfo>;
export declare function isBill(i: { kind: string; number?: string | null }): boolean;
export declare const AI_TITLE: RegExp;
export declare function billKey(number: string | null | undefined): string;

export interface FeedRow {
  number: string;
  title: string;
  ai: boolean;
  stage: string;
  date: string | null;
  url: string | null;
}
export interface StateFeedSummary {
  states: Record<string, { bills: number; aiLaws: number; laws: FeedRow[]; recent: FeedRow[] }>;
  since: string;
  generatedAt: string;
}
export declare function summarizeStateFeed(feed: unknown, now?: number, maxAgeDays?: number): StateFeedSummary | null;
