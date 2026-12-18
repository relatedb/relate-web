// /badges/official.json: the official badge as a shields.io endpoint, `https://img.shields.io/endpoint?url=<this address>`.
import type { APIRoute } from 'astro';
import { badgeJson, OFFICIAL_BADGE as B } from '../../lib/badges.ts';

export const GET: APIRoute = () => new Response(JSON.stringify(badgeJson(B.label, B.message, B.tone)) + '\n', { headers: { 'Content-Type': 'application/json' } });
