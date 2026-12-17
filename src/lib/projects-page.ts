// What a projects page hands to the ProjectsBrowser component: one list per scope, each project once
// with its position under both rankings (the ranking switch reorders the items with CSS, so the
// page carries no duplicate list).
import { awardsOf, THEMES, type AwardDef, type Category, type Project } from './projects.ts';
import { projectPath } from './project-page.ts';
import { badgePath, badgeText, embedMarkdown } from './badges.ts';
import type { LandingCard, LandingHero, LandingSection, LandingTone } from './landing.ts';
import { ranked, type Scope, type Store } from './projects-store.ts';

export interface Item { p: Project; activity: number; stars: number }
export interface ScopedList { scope: { id: Scope; label: string }; items: Item[] }

export function listsFor(store: Store, scopes: readonly { id: Scope; label: string }[], topics?: string[], leaveOut: Set<string> = new Set(), created?: { from: string; to: string }): ScopedList[] {
  return scopes.map((scope) => {
    const byActivity = ranked(store, 'activity', scope.id, topics, created).filter((p) => !leaveOut.has(p.fullName));
    const starRank = new Map(ranked(store, 'stars', scope.id, topics, created).filter((p) => !leaveOut.has(p.fullName)).map((p, i) => [p.fullName, i + 1]));
    return { scope, items: byActivity.map((p, i) => ({ p, activity: i + 1, stars: starRank.get(p.fullName) ?? i + 1 })) };
  });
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

const themeLabel = new Map<string, string>(THEMES.map((t) => [t.id, t.label]));
const themeEmoji = new Map<string, string>(THEMES.map((t) => [t.id, t.emoji]));

/** A project as a landing card (src/lib/landing.ts): the one place a project's facts become a card's, for an event's page and a theme's alike. */
export function cardOf(p: Project, extra: Partial<Pick<LandingCard, 'eyebrow' | 'glyph' | 'badge' | 'details'>> & { tone: LandingTone }): LandingCard {
  return {
    id: p.fullName,
    title: p.fullName,
    url: projectPath(p.fullName),
    github: p.url,
    blurb: p.description || p.summary || undefined,
    facts: [...(p.stars > 0 ? [`${p.stars.toLocaleString('en-US')} ${p.stars === 1 ? 'star' : 'stars'}`] : []), ...(p.language ? [p.language] : [])],
    chips: (p.themes ?? []).map((t) => ({ label: themeLabel.get(t) ?? t, emoji: themeEmoji.get(t) })),
    ...extra,
  };
}

/** Places take the brand colours in turn; the named awards each have one of their own. */
const PLACE_TONES: LandingTone[] = ['brand', 'rel', 'warm'];
/** The emoji at the head of each section of an event's page; the awards' own `emoji` heads a group. */
const SECTION_EMOJI: Record<string, string> = { winners: '🏆', 'community-choice': '💚', 'honorable-mention': '🎖️' };
const toneOfSection = (id: string): LandingTone => (id === 'community-choice' ? 'success' : 'muted');

/**
 * An event's hero sections as a landing page's: the ranked places as the podium, a named award with a
 * few holders as a rail, one with many as a grid. The place's number and badge come from its award.
 */
export function eventSections(sections: HeroSection[], event: string, eventLabel: string, page: string): LandingSection[] {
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
          glyph: best.rank ? String(best.rank) : undefined,
          badge: { src: `${badgePath(best.id, p.fullName)}.compact.svg`, alt: `${eventLabel}: ${badgeText(best, event).message}` },
          details: {
            summary: 'Badge for the README',
            items: held.map((d) => ({
              images: [`${badgePath(d.id, p.fullName)}.svg`, `${badgePath(d.id, p.fullName)}.compact.svg`],
              code: [embedMarkdown(d, eventLabel, p.fullName, page), embedMarkdown(d, eventLabel, p.fullName, page, true)],
            })),
          },
        });
      }),
    })),
  }));
}

/**
 * The hero of a category's landing page: its own words (`landing`) and counts that are read, never typed.
 * A category with awards but no words of its own gets its description; one with neither has no landing page.
 */
export function landingHero(category: Category, counts: { awards: number; projects: number }): LandingHero | undefined {
  if (!category.landing && counts.awards === 0) return undefined;
  const { kicker, emoji, lede, art } = category.landing ?? { kicker: 'Projects', emoji: undefined, lede: category.description, art: undefined };
  return {
    kicker,
    emoji,
    title: category.label,
    lede,
    art,
    stats: [
      ...(counts.awards > 0 ? [{ value: String(counts.awards), label: 'awards' }] : []),
      { value: counts.projects.toLocaleString('en-US'), label: 'projects' },
    ],
    actions: [
      { label: 'Browse every project', href: '#all' },
      ...(category.about ? [{ label: category.about.linkLabel, href: category.about.url, external: true }] : []),
    ],
  };
}
