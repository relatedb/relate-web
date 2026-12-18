// The page of one project, /projects/@<owner>/<repo>/, and of an owner, /projects/@<owner>/ (ADR-0085):
// where they are, which pages are indexed, and the projects like it. Pure.
//
// A GitHub account is always written with its `@` (as an npm scope is). A login cannot contain one, so no
// account can take the address of a category or an event, whatever it is called; the pages we name
// (`/projects/<category>/`, `/projects/<event>/`) never begin with it.
import { AWARDS, CATEGORIES, COLLECTIONS, type AwardDef, type Project } from './projects.ts';
import { badgePath, badgeText, OFFICIAL_BADGE } from './badges.ts';

/** The owner of a repository, as GitHub spells it. */
export const ownerOf = (fullName: string): string => fullName.split('/')[0];

/** An owner's page: lowercase, since a static host's paths are case-sensitive (as the badge addresses are). */
export const ownerPath = (owner: string): string => `/projects/@${owner.toLowerCase()}/`;

/** The project's page, under its owner's. */
export const projectPath = (fullName: string): string => `/projects/@${fullName.toLowerCase()}/`;

/**
 * Whether the page is indexed and in the sitemap (ADR-0085): the project's own, a curated one, an entry of
 * an event (someone recorded it as taking part), or one that holds an award. The rest are
 * reachable by link only, so several hundred thin pages do not outrank the repositories for their own names.
 */
export const indexable = (p: Pick<Project, 'official' | 'source' | 'awards' | 'events'>): boolean => !!p.official || p.source === 'official' || p.source === 'curated' || (p.events?.length ?? 0) > 0 || (p.awards?.length ?? 0) > 0;

/** A category's page, when it has one a reader can be sent to (it is listed). */
export const categoryPath = (id: string): string | undefined => (CATEGORIES.find((c) => c.id === id)?.listed ? `/projects/${id}/` : undefined);

/** The categories a page draws for a project: its one (ADR-0086), as a list so a chip row stays a list. One place, so every page agrees. */
export const shownCategories = (p: Pick<Project, 'category'>): string[] => (p.category ? [p.category] : []);

/** The awards a project holds, the best first. */
export const heldAwards = (p: Pick<Project, 'awards'>): AwardDef[] =>
  (p.awards ?? []).map((id) => AWARDS.find((a) => a.id === id)).filter((a): a is AwardDef => !!a).sort((x, y) => (x.rank ?? 99) - (y.rank ?? 99));

/** What a project's card shows of its badges, in order: Official for the project's own repositories, then its awards, best first. Compact form; the words are the hover text. */
export function badgesOf(p: Pick<Project, 'fullName' | 'awards' | 'source'>): { src: string; alt: string; href?: string }[] {
  const out: { src: string; alt: string; href?: string }[] = [];
  if (p.source === 'official') out.push({ src: `${OFFICIAL_BADGE.path}.compact.svg`, alt: `${OFFICIAL_BADGE.label}: ${OFFICIAL_BADGE.message}` });
  for (const a of heldAwards(p)) { const b = badgeOf(p, a, 'compact'); out.push({ src: b.src, alt: b.alt, href: b.href }); }
  return out;
}

/** An award as a badge: the picture, what it says, and the event's page it leads to (none when the event has no page). Every presentation of a project draws these the same way. */
export function badgeOf(p: Pick<Project, 'fullName'>, a: AwardDef, size: 'full' | 'compact' = 'full'): { src: string; alt: string; label: string; href?: string; compact: string } {
  const event = COLLECTIONS.find((c) => c.event === a.event)?.label ?? a.event;
  const label = badgeText(a, event).message;
  return { src: `${badgePath(a.id, p.fullName)}${size === 'compact' ? '.compact' : ''}.svg`, alt: `${event}: ${label}`, label, href: eventPath(a), compact: `${badgePath(a.id, p.fullName)}.compact.svg` };
}

export type LinkKind = 'site' | 'video' | 'read' | 'event';
export interface PageLink { kind: LinkKind; href: string; /** What the link says it is. */ label: string; /** Where it goes: the site's name, to read before following it. */ host: string; /** Which mark to draw. */ icon: 'youtube' | 'play' | 'devpost' | 'link' | 'read' }

const hostOf = (href: string): string => new URL(href).hostname.replace(/^www\./, '');
const is = (host: string, domain: string): boolean => host === domain || host.endsWith(`.${domain}`);

/**
 * The places a project's page sends a reader besides its repository, in the order to read them: the website
 * its author set on the repository, its demo videos, what has been written about it, and its entries in events. Every one is an
 * address; the mark and the words come from where it goes, so no platform is a field of its own.
 */
export function projectLinks(p: Pick<Project, 'homepage' | 'videos' | 'publications' | 'events'>): PageLink[] {
  const out: PageLink[] = [];
  if (p.homepage) out.push({ kind: 'site', href: p.homepage, label: 'Website', host: hostOf(p.homepage), icon: 'link' });
  for (const href of p.videos ?? []) {
    const host = hostOf(href);
    out.push({ kind: 'video', href, label: 'Watch the demo', host, icon: is(host, 'youtube.com') || host === 'youtu.be' ? 'youtube' : 'play' });
  }
  for (const href of p.publications ?? []) out.push({ kind: 'read', href, label: 'Read', host: hostOf(href), icon: 'read' });
  for (const e of p.events ?? []) {
    if (!e.url) continue;
    const host = hostOf(e.url);
    out.push({ kind: 'event', href: e.url, label: is(host, 'devpost.com') ? 'The Devpost entry' : 'The entry', host, icon: is(host, 'devpost.com') ? 'devpost' : 'link' });
  }
  return out;
}

/** The emoji (scripts/emoji-font/emoji.txt) a project's page draws: what kind of project it is, and the heads of its sections. */
export const KIND_EMOJI = { integration: '🔌', tool: '🧰', app: '🚀' } as const;
export const PAGE_EMOJI = { awards: '🏆', categories: '🗂️', featured: '⭐', active: '✨', starred: '🌟' } as const;

/** The landing page of the event an award belongs to: where its badge leads back to (undefined when the event has no page). */
export const eventPath = (award: Pick<AwardDef, 'event'>): string | undefined => {
  const c = COLLECTIONS.find((x) => x.event === award.event);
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

/** The issue form that asks us to add a link to a project's page: the repository is filled in, and we decide what goes on the page. */
export const addLinkUrl = (fullName: string): string =>
  `https://github.com/relatedb/relate-web/issues/new?${new URLSearchParams({ template: 'add-a-link.yml', title: `Add a link to ${fullName}`, project: fullName }).toString()}`;
