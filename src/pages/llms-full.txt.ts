import type { APIRoute } from 'astro';
import { llmsFullTxt } from '../lib/llms';

/** The site's own words in one plain-text file for AI tools (see /llms.txt). */
export const GET: APIRoute = () => llmsFullTxt();
