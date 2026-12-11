import type { APIRoute } from 'astro';
import { renderCard, type Card } from '../../lib/og';
import { allCards, cardPath } from '../../lib/og-cards';

export async function getStaticPaths() {
  const cards = await allCards();
  return [...cards].map(([page, card]) => ({
    params: { slug: cardPath(page).replace(/^\/og\/|\.png$/g, '') },
    props: { card },
  }));
}

export const GET: APIRoute = async ({ props }) => {
  const png = await renderCard(props.card as Card);
  return new Response(new Uint8Array(png), { headers: { 'content-type': 'image/png' } });
};
