// /badges/<award>/<owner>/<repo>.json (ADR-0080): the same badge as a shields.io endpoint,
// `https://img.shields.io/endpoint?url=<this address>`.
import type { APIRoute } from 'astro';

import { badgePath, badgeJson, badgeText, toneOf } from '../../../../lib/badges.ts';
import { COLLECTIONS } from '../../../../lib/projects.ts';
import { heldBadges, openStore } from '../../../../lib/projects-store.ts';

export function getStaticPaths() {
  const store = openStore(undefined, { readOnly: true });
  return heldBadges(store).map(({ def, fullName }) => {
    const [, , award, owner, repo] = badgePath(def.id, fullName).split('/');
    const event = COLLECTIONS.find((c) => c.event === def.event)?.label ?? def.event;
    return { params: { award, owner, repo }, props: { def, event } };
  });
}

export const GET: APIRoute = ({ props }) => {
  const { label, message } = badgeText(props.def, props.event);
  return new Response(JSON.stringify(badgeJson(label, message, toneOf(props.def))) + '\n', { headers: { 'Content-Type': 'application/json' } });
};
