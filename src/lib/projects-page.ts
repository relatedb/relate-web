// What a projects page hands to the ProjectsBrowser component: one list per scope, each project once
// with its position under both rankings (the ranking switch reorders the items with CSS, so the
// page carries no duplicate list).
import { awardsOf, type AwardDef, type Project } from './projects.ts';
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

export interface HeroGroup { label?: string; items: Winner[] }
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
    else s.groups.push({ label: d.group, items });
  }
  return sections.filter((s) => s.groups.length > 0);
}
