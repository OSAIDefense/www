import type { APIRoute } from 'astro';
import { llmsTxt } from '../lib/llms';

/** The site map for AI tools (llmstxt.org), built from the same content as the pages. */
export const GET: APIRoute = () => llmsTxt();
