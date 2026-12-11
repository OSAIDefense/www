import type { APIRoute } from 'astro';
import { renderCard } from '../../lib/og';

export const GET: APIRoute = async () => {
  const png = await renderCard({ kicker: 'Keep AI open', title: 'AI Shouldn’t Belong to Just a Few.' });
  return new Response(new Uint8Array(png), { headers: { 'content-type': 'image/png' } });
};
