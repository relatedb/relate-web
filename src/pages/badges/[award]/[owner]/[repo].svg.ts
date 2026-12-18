// /badges/<award>/<owner>/<repo>.svg (ADR-0080): the award's badge for one repository, built with the
// site for each award a shown project holds. Lowercase, since a static host's paths are case-sensitive.
import type { APIRoute } from 'astro';

import { badgePath, badgeSvg, badgeText, toneOf } from '../../../../lib/badges.ts';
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
  return new Response(badgeSvg(label, message, toneOf(props.def), props.def.icon), { headers: { 'Content-Type': 'image/svg+xml' } });
};
