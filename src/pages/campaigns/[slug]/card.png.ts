import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { renderCard, type Card } from '../../../lib/og';
import { isPublishable } from '../../../lib/legislation';
import { allCards } from '../../../lib/og-cards';

// Downloadable campaign graphic: the same card used when the campaign is shared.
export async function getStaticPaths() {
  const all = await getCollection('campaigns');
  const cards = await allCards();
  return all
    .filter((c) => isPublishable(c.data.review))
    .map((c) => ({ params: { slug: c.id }, props: { card: cards.get(`/campaigns/${c.id}/`) } }));
}

export const GET: APIRoute = async ({ props }) => {
  const png = await renderCard(props.card as Card);
  return new Response(new Uint8Array(png), { headers: { 'content-type': 'image/png' } });
};
