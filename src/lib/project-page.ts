// The page of one project, /projects/@<owner>/<repo>/, and of an owner, /projects/@<owner>/ (ADR-0085):
// where they are, which pages are indexed, and the projects like it. Pure.
//
// A GitHub account is always written with its `@` (as an npm scope is). A login cannot contain one, so no
// account can take the address of a theme or an event, whatever it is called; the pages we name
// (`/projects/<theme>/`, `/projects/<event>/`) never begin with it.
import { CATEGORIES, type AwardDef, type Project } from './projects.ts';

/** The owner of a repository, as GitHub spells it. */
export const ownerOf = (fullName: string): string => fullName.split('/')[0];

/** An owner's page: lowercase, since a static host's paths are case-sensitive (as the badge addresses are). */
export const ownerPath = (owner: string): string => `/projects/@${owner.toLowerCase()}/`;

/** The project's page, under its owner's. */
export const projectPath = (fullName: string): string => `/projects/@${fullName.toLowerCase()}/`;

/**
 * Whether the page is indexed and in the sitemap (ADR-0085): the project's own, a curated one, or one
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
/**
 * The themes a page draws for a project. A project is filed under up to two, but until the classifier is
 * reworked (with the theme pages, ADR-0086) only the first is shown; the filter and "projects like this"
 * still use both. One place, so every page agrees.
 */
export const shownThemes = (p: Pick<Project, 'themes'>): string[] => (p.themes ?? []).slice(0, 1);

export const KIND_EMOJI = { integration: '🔌', tool: '🧰', app: '🚀' } as const;
export const PAGE_EMOJI = { awards: '🏆', themes: '🗂️', related: '🕸️' } as const;

/** The landing page of the event an award belongs to: where its badge leads back to (undefined when the event has no page). */
export const eventPath = (award: Pick<AwardDef, 'event'>): string | undefined => {
  const c = CATEGORIES.find((x) => x.event === award.event);
  return c && `/projects/${c.id}/`;
};

/**
 * The name a project goes by, for a heading. Entries open their description with it ("MyHealthCoach: my
 * lab reports…", "Vine Context – P2P shared…"): that opening, when it is a short name, is the name and
 * the rest is the blurb. Otherwise the repository's name, in words ("alterminder/karto" is "Karto").
 */
export function displayName(p: Pick<Project, 'fullName' | 'description' | 'summary'>): { name: string; blurb: string | undefined } {
  const text = (p.description || p.summary || '').trim();
  const m = /^([^:\u2013\u2014]{2,32}?)\s*(?::|\s[\u2013\u2014-]\s)\s*(.+)$/s.exec(text);
  if (m && m[1].trim().split(/\s+/).length <= 4 && !/[.!?]$/.test(m[1])) return { name: m[1].trim(), blurb: m[2].trim().replace(/^./, (c) => c.toUpperCase()) };
  const repo = p.fullName.split('/')[1] ?? p.fullName;
  const name = repo.split(/[-_.]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
  return { name, blurb: text || undefined };
}
