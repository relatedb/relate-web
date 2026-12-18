// What a projects page hands to the ProjectsBrowser component: one list, each project once
// with its position under both rankings (the ranking switch reorders the items with CSS, so the
// page carries no duplicate list).
import { awardsOf, CATEGORIES, type AwardDef, type Category, type Collection, type Project } from './projects.ts';
import { badgeOf, categoryPath, displayName, heldAwards, PAGE_EMOJI, projectPath, shownCategories } from './project-page.ts';
import { badgePath, badgeText } from './badges.ts';
import type { LandingCard, LandingHero, LandingSection, LandingTone } from './landing.ts';
import { ranked, type Store } from './projects-store.ts';

export interface Item { p: Project; activity: number; stars: number }
/**
 * Every listed project (the community's and the project's own repositories together), each once with its
 * position under both rankings. With `event`, only those that took part in it (ADR-0085); `leaveOut` drops some.
 */
export function itemsFor(store: Store, event?: string, leaveOut: Set<string> = new Set()): Item[] {
  const all = (by: 'activity' | 'stars') => [...ranked(store, by, 'community', event), ...ranked(store, by, 'official', event)].filter((p) => !leaveOut.has(p.fullName));
  const byActivity = all('activity').sort((a, b) => b.pushedAt.localeCompare(a.pushedAt) || b.stars - a.stars || a.fullName.localeCompare(b.fullName));
  const starRank = new Map(all('stars').sort((a, b) => b.stars - a.stars || b.pushedAt.localeCompare(a.pushedAt) || a.fullName.localeCompare(b.fullName)).map((p, i) => [p.fullName, i + 1]));
  return byActivity.map((p, i) => ({ p, activity: i + 1, stars: starRank.get(p.fullName) ?? i + 1 }));
}

export interface Winner { p: Project; held: AwardDef[] }

/**
 * The winners of an event: each project holding one of its awards, placed by the best award it holds
 * (places by rank, then the named awards as defined), once. Taken from every shown project, not only
 * the ones carrying the event's topic: a winner's topic is recommended of an entry, not required.
 */
export function winnersOf(everyone: Project[], event: string): Winner[] {
  const defs = awardsOf(event);
  const order = new Map(defs.map((d, i) => [d.id, i]));
  return everyone
    .map((p) => ({ p, held: defs.filter((d) => p.awards?.includes(d.id)) }))
    .filter((w) => w.held.length > 0)
    .sort((a, b) => order.get(a.held[0].id)! - order.get(b.held[0].id)! || a.p.fullName.localeCompare(b.p.fullName));
}

export interface HeroGroup { label?: string; emoji?: string; items: Winner[] }
export interface HeroSection { id: string; title: string; ranked: boolean; groups: HeroGroup[] }

/**
 * The hero of an event as sections, in the order of its awards: the ranked places together as
 * "Winners", then one section for each named award title ("Community choice", "Honorable mention").
 * Within a section a project holding an award with a `group` goes under that heading, in the
 * order the awards are defined; the projects of a group are alphabetical.
 */
export function heroSections(winners: Winner[], event: string): HeroSection[] {
  const defs = awardsOf(event);
  const sections: HeroSection[] = [];
  for (const d of defs) {
    const id = d.rank ? 'winners' : d.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    let s = sections.find((x) => x.id === id);
    if (!s) sections.push((s = { id, title: d.rank ? 'Winners' : d.title === 'Honorable mention' ? 'Honorable mentions' : d.title, ranked: !!d.rank, groups: [] }));
    const items = winners.filter((w) => w.held[0].id === d.id);
    if (items.length === 0) continue;
    if (d.rank) (s.groups[0] ??= { items: [] }).items.push(...items);
    else s.groups.push({ label: d.group, emoji: d.emoji, items });
  }
  return sections.filter((s) => s.groups.length > 0);
}

const categoryLabel = new Map<string, string>(CATEGORIES.map((t) => [t.id, t.label]));
const categoryEmoji = new Map<string, string>(CATEGORIES.map((t) => [t.id, t.emoji]));

/** A project as a landing card (src/lib/landing.ts): the one place a project's facts become a card's, for an event's page and a category's alike. */
export function cardOf(p: Project, extra: Partial<Pick<LandingCard, 'eyebrow' | 'badge'>> & { tone: LandingTone }): LandingCard {
  const named = displayName(p);
  // A project that holds an award wears its badge wherever it is drawn; a page that says more (an event's podium) passes its own.
  const best = heldAwards(p)[0];
  const worn = best && badgeOf(p, best, 'compact');
  return {
    id: p.fullName,
    ...(worn ? { eyebrow: worn.label, badge: { src: worn.src, alt: worn.alt } } : {}),
    title: named.name,
    subtitle: p.fullName,
    url: projectPath(p.fullName),
    github: p.url,
    blurb: named.blurb,
    chips: shownCategories(p).map((t) => ({ label: categoryLabel.get(t) ?? t, emoji: categoryEmoji.get(t), href: categoryPath(t) })),
    ...extra,
  };
}

/** Places take the brand colours in turn; the named awards each have one of their own. */
const PLACE_TONES: LandingTone[] = ['brand', 'rel', 'warm'];
/** The emoji at the head of each section of an event's page; the awards' own `emoji` heads a group. */
const SECTION_EMOJI: Record<string, string> = { winners: '🏆', 'community-choice': '❤️', 'honorable-mention': '🎖️' };
const toneOfSection = (id: string): LandingTone => (id === 'community-choice' ? 'success' : 'muted');

/**
 * An event's hero sections as a landing page's: the ranked places as the podium, a named award with a
 * few holders as a rail, one with many as a grid. The place's number and badge come from its award.
 */
export function eventSections(sections: HeroSection[], event: string, eventLabel: string): LandingSection[] {
  return sections.map((sec) => ({
    id: sec.id,
    title: sec.title,
    emoji: SECTION_EMOJI[sec.id],
    layout: sec.ranked ? 'podium' : sec.groups.length === 1 && sec.groups[0].items.length <= 8 ? 'rail' : 'grid',
    groups: sec.groups.map((g) => ({
      label: g.label,
      emoji: g.emoji,
      cards: g.items.map(({ p, held }) => {
        const best = held[0];
        return cardOf(p, {
          eyebrow: badgeText(best, event).message,
          tone: best.rank ? PLACE_TONES[Math.min(best.rank, 3) - 1] : toneOfSection(sec.id),
          badge: { src: `${badgePath(best.id, p.fullName)}.compact.svg`, alt: `${eventLabel}: ${badgeText(best, event).message}` },
        });
      }),
    })),
  }));
}

/**
 * The hero of a collection's landing page: its own words (`landing`) and counts that are read, never typed.
 * A collection with awards but no words of its own gets its description; one with neither has no landing page.
 */
export function landingHero(collection: Collection, counts: { awards: number; projects: number }): LandingHero | undefined {
  if (!collection.landing && counts.awards === 0) return undefined;
  const { kicker, emoji, lede, art } = collection.landing ?? { kicker: 'Projects', emoji: undefined, lede: collection.description, art: undefined };
  return {
    kicker,
    emoji,
    title: collection.label,
    lede,
    art,
    stats: [
      ...(collection.participants ? [{ value: collection.participants.toLocaleString('en-US'), label: 'builders' }] : []),
      { value: (collection.submissions ?? counts.projects).toLocaleString('en-US'), label: 'projects' },
      ...(counts.awards > 0 ? [{ value: String(counts.awards), label: 'awards' }] : []),
    ],
    actions: [],
  };
}

/** How many projects each of a category page's rails shows. */
export const CATEGORY_RAIL = 4;

/** The shown projects filed under a category, community and official together, by stars and by recent activity. */
export function categoryMembers(store: Store, id: string): { byStars: Project[]; byActivity: Project[] } {
  const both = (by: 'stars' | 'activity') => [...ranked(store, by, 'community'), ...ranked(store, by, 'official')].filter((p) => p.category === id);
  const byStars = both('stars').sort((a, b) => b.stars - a.stars || b.pushedAt.localeCompare(a.pushedAt) || a.fullName.localeCompare(b.fullName));
  const byActivity = both('activity').sort((a, b) => b.pushedAt.localeCompare(a.pushedAt) || b.stars - a.stars || a.fullName.localeCompare(b.fullName));
  return { byStars, byActivity };
}

/** The hero of a category's page: its sentence and a count that is read, never typed. */
export function categoryHero(category: Category, count: number): LandingHero {
  return {
    kicker: category.audience === 'developer' ? 'For developers' : 'Apps',
    emoji: category.emoji,
    title: category.label,
    lede: category.lede,
    stats: [{ value: String(count), label: count === 1 ? 'project' : 'projects' }],
    actions: [],
  };
}

/**
 * The sections above a category's list (ADR-0086): the projects a person featured, the most recently
 * active, the most starred, each project once. `shown` is every project drawn, so the list below can leave them out.
 */
export function categorySections(m: { byStars: Project[]; byActivity: Project[] }): { sections: LandingSection[]; shown: Set<string> } {
  const shown = new Set<string>();
  const take = (from: Project[], n: number) => {
    const out = from.filter((p) => !shown.has(p.fullName)).slice(0, n);
    for (const p of out) shown.add(p.fullName);
    return out;
  };
  const rail = (id: string, title: string, emoji: string, tone: LandingTone, eyebrow: string, ps: Project[]): LandingSection[] =>
    ps.length === 0 ? [] : [{ id, title, emoji, layout: 'rail', groups: [{ cards: ps.map((p) => cardOf(p, { tone, eyebrow })) }] }];
  const featured = take(m.byStars.filter((p) => p.featured), 8);
  return {
    sections: [
      ...rail('featured', 'Featured', PAGE_EMOJI.featured, 'brand', 'Featured', featured),
      ...rail('active', 'Recently active', PAGE_EMOJI.active, 'rel', 'Recently active', take(m.byActivity, CATEGORY_RAIL)),
      ...rail('starred', 'Most starred', PAGE_EMOJI.starred, 'warm', 'Most starred', take(m.byStars.filter((p) => p.stars > 0), CATEGORY_RAIL)),
    ],
    shown,
  };
}

/** The list under a category's sections: its projects not already drawn above, with their positions under both rankings. */
export function categoryList(m: { byStars: Project[]; byActivity: Project[] }, shown: Set<string>): Item[] {
  const starRank = new Map(m.byStars.filter((p) => !shown.has(p.fullName)).map((p, i) => [p.fullName, i + 1]));
  return m.byActivity.filter((p) => !shown.has(p.fullName)).map((p, i) => ({ p, activity: i + 1, stars: starRank.get(p.fullName) ?? i + 1 }));
}
