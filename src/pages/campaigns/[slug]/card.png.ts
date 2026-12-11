import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { renderCard } from '../../../lib/og';
import { isPublishable } from '../../../lib/legislation';

export async function getStaticPaths() {
  const all = await getCollection('campaigns');
  return all.filter((c) => isPublishable(c.data.review)).map((c) => ({ params: { slug: c.id }, props: { title: c.data.title } }));
}

export const GET: APIRoute = async ({ props }) => {
  const png = await renderCard({ kicker: 'Take action', title: props.title as string, footer: 'Two minutes. Your lawmakers. Your voice.' });
  return new Response(new Uint8Array(png), { headers: { 'content-type': 'image/png' } });
};
