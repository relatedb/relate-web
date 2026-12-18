// /badges/official.compact.svg: the short form of the official badge, both nodes round, each holding only its mark.
import type { APIRoute } from 'astro';
import { badgeSvg, OFFICIAL_BADGE as B } from '../../lib/badges.ts';

export const GET: APIRoute = () => new Response(badgeSvg(B.label, B.message, B.tone, B.icon, true), { headers: { 'Content-Type': 'image/svg+xml' } });
