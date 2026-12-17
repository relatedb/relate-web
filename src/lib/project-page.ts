// The page of one project, /projects/<owner>/<repo>/ (ADR-0087): where it is, which pages are
// indexed, and the projects like it. Pure.
import { CATEGORIES, type AwardDef, type Project } from './projects.ts';

/** The project's page: lowercase, since a static host's paths are case-sensitive (as the badge addresses are). */
export const projectPath = (fullName: string): string => `/projects/${fullName.toLowerCase()}/`;

/**
 * Whether the page is indexed and in the sitemap (ADR-0087): the project's own, a curated one, or one
 * that holds an award. The rest are reachable by link only, so several hundred thin pages do not
 * outrank the repositories for their own names.
 */
export const indexable = (p: Pick<Project, 'official' | 'source' | 'awards'>): boolean => !!p.official || p.source === 'curated' || (p.awards?.length ?? 0) > 0;

/** Projects that share a theme with `p`, the most starred first, never `p`; `by` is the theme they share. */
export function relatedTo(everyone: Project[], p: Project, limit = 6): { p: Project; theme: string }[] {
  const mine = new Set(p.themes ?? []);
  return everyone
    .filter((q) => q.fullName !== p.fullName)
    .map((q) => ({ p: q, theme: (q.themes ?? []).find((t) => mine.has(t)) }))
    .filter((r): r is { p: Project; theme: string } => !!r.theme)
    .sort((a, b) => b.p.stars - a.p.stars || a.p.fullName.localeCompare(b.p.fullName))
    .slice(0, limit);
}

/** The emoji (scripts/emoji-font/emoji.txt) a project's page draws: what kind of project it is, and the heads of its sections. */
export const KIND_EMOJI = { integration: '🔌', tool: '🧰', app: '🚀' } as const;
export const PAGE_EMOJI = { awards: '🏆', themes: '🗂️', related: '🕸️' } as const;

/** The landing page of the event an award belongs to: where its badge leads back to (undefined when the event has no page). */
export const eventPath = (award: Pick<AwardDef, 'event'>): string | undefined => {
  const c = CATEGORIES.find((x) => x.event === award.event);
  return c && `/projects/${c.id}/`;
};
