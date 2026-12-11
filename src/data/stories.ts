import { stories as data } from '../lib/site-content';

/**
 * Illustrative composite scenarios. These are NOT real people and must
 * always render with the "Illustrative scenario" label.
 */
export interface Story {
  slug: string;
  name: string;
  role: string;
  sector: string;
  setting: string;
  wants: string[];
  open: string;
  closed: string;
  accent: string;
  glyph: 'cart' | 'wrench' | 'utensils' | 'code' | 'book' | 'sprout' | 'gear' | 'cap' | 'pulse';
}

// The text lives in src/content/site/stories.json (editable at /admin).
export const stories: Story[] = data;
