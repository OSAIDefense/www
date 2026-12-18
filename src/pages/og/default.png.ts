import type { APIRoute } from 'astro';
import { renderCard } from '../../lib/og';
import { defaultCard } from '../../lib/og-cards';

export const GET: APIRoute = async () => {
  const png = await renderCard(defaultCard);
  return new Response(new Uint8Array(png), { headers: { 'content-type': 'image/png' } });
};
