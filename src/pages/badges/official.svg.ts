// /badges/official.svg: the badge of the project's own repositories, `(Relate)-->(Official)`. One picture for all of them.
import type { APIRoute } from 'astro';
import { badgeSvg, OFFICIAL_BADGE as B } from '../../lib/badges.ts';

export const GET: APIRoute = () => new Response(badgeSvg(B.label, B.message, B.tone, B.icon), { headers: { 'Content-Type': 'image/svg+xml' } });
