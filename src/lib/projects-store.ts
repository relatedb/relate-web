// The projects store (ADR-0076): the listed repositories as a relate graph, a directory store
// with the `json` codec so a refresh shows up as a diff in `git diff`. Node only: the refresh
// script, the /projects/ page at build and the tests share it.
//
//   (:Project {fullName, url, description, stars, pushedAt, listed, contentKey, reviewedKey?,
//              pending?, hidden?, hiddenBy?, hiddenReason?, override?, summary?, readmeKey?, readmePushedAt?,
//              reviewedReadmeKey?, themed?, themeOverride?, excluded?, excludedReason?,
//              source?, kind?, note?, docsUrl?, devpostUrl?, videoUrl?, links?, publications?})
//     -[:FORK_OF]->(:Project)       (a curated fork that maintains the integration of its upstream: one entry)
//     -[:OWNED_BY]->(:Owner {login})
//     -[:WRITTEN_IN]->(:Language {name})
//     -[:TAGGED]->(:Topic {name})
//     -[:ABOUT]->(:Theme {id})      (at most two, set by the review; `themed` marks a project as labelled)
//   (:Refresh {id: 'latest', at})
//
// Every statement is a `.cypher` file in src/lib/projects-queries/ (ADR-0078), run through
// projects-queries.ts; this module holds the connection, the transactions and the rules between them.
//
// Review (projects-review.ts): `contentKey` hashes the text the model reads; `reviewedKey` is the key
// at the last review. A new project, or a reviewed one whose text changed, is `pending` (not shown)
// until its next review. `hidden` is set by the model (`hiddenBy: 'model'`) or by hand (a
// `relate query` statement); a person who shows a project again sets `override`, and the model
// never hides it after that. The review also reads the README (projects-readme.ts): `readmeKey` hashes
// its cleaned excerpt, `readmePushedAt` is the push it was read at (a README is read again only after
// a newer push), and `reviewedReadmeKey` is the key at the last review. A README change gets the
// project reviewed again but never makes it `pending`: what is shown was screened on its description
// and stays shown until the new verdict. `summary` is the review's sentence on what it is for. The review also files a project under themes (projects.ts THEMES);
// a person who sets the themes by hand sets `themeOverride`, and a review leaves them alone.
//
// `source` is where a project came from (ADR-0079): `discovered` by the topic search, `official` (the
// organization's own) or `curated`, added on purpose with `npm run projects -- add`. A curated project is
// not unlisted when the search stops returning it, is never hidden by the model, and has its stars and
// last push read from GitHub directly (`refreshCurated`); if the search also finds it, the curated record wins.
// `kind` is integration, tool or app (none: an app), set by a person.
//
//   (:Project)-[:AWARDED]->(:Award {id, event, title, rank?})   written by `npm run projects -- award`
//   only (ADR-0080); the refresh and the review never create, change or remove one.
//
// `excluded` is a person's decision to keep a repository out (ADR-0078, `npm run projects -- exclude`):
// the refresh does not fetch, read, review or list it, and never clears the flag. A project that was
// never discovered can be excluded in advance, as a stub holding only `fullName` and the flag.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { AWARDS, type AwardDef, type Project } from './projects.ts';
import type { ReviewItem, Verdict } from './projects-review.ts';
import { exec, runQuery, transaction } from './projects-queries.ts';
import { flagClaims, type BadgeFlag } from './projects-badges.ts';

type Value = string | number | boolean | null;
interface Connection { query(cypher: string, params?: Record<string, unknown>): { rows: Record<string, Value>[] }; begin(): void; commit(): unknown; rollback(): void }
interface Db { connect(): Connection; checkpoint(): void }
type Open = (uri: string, options?: { readOnly?: boolean }) => Db;

// @relate/relate is CommonJS and loads a native library: load it with require, once.
const { Database } = createRequire(import.meta.url)('@relate/relate') as { Database: { open: Open } };

/** The committed store. */
export const STORE_DIR = join(process.cwd(), 'src', 'data', 'projects.relate');

export interface Store { db: Db; conn: Connection }

/** Opens the store (a new directory store is created with the json codec). `:memory:` for tests. */
export function openStore(uri: string = STORE_DIR, options: { readOnly?: boolean } = {}): Store {
  process.env.RELATE_SNAPSHOT_FORMAT ??= 'json';
  const db = Database.open(uri, options);
  return { db, conn: db.connect() };
}

const SCHEMA = ['schema-project', 'schema-owner', 'schema-language', 'schema-topic', 'schema-theme', 'schema-award'];

export const contentKey = (p: Pick<Project, 'fullName' | 'description' | 'topics'>): string =>
  createHash('sha256').update(JSON.stringify([p.fullName, p.description, p.topics ?? []])).digest('hex').slice(0, 16);

/**
 * Brings the store in line with a refresh, in one transaction: every project in `all` is created
 * or updated and marked listed, except the ones a person excluded; a discovered project that is no
 * longer there is marked unlisted, not deleted, so its history stays. A project a person added is
 * not found by the search and stays listed. A new project, and a reviewed one whose text changed, is
 * marked pending. `hidden`, `override` and `excluded` are left alone.
 */
export function upsert(store: Store, all: Project[], fetchedAt: string): void {
  const out = excludedNames(store);
  const listings = all.filter((p) => !out.has(p.fullName.toLowerCase()));
  const known = new Map<string, { reviewedKey: string | null; pending: boolean; source: string | null }>();
  for (const r of exec(store.conn, 'known-projects')) known.set(r.fullName, { reviewedKey: r.reviewedKey ?? null, pending: r.pending === true, source: r.source ?? null });
  transaction(store, (run) => {
    for (const s of SCHEMA) run(s);
    for (const p of listings) {
      const owner = p.fullName.split('/')[0];
      const key = contentKey(p);
      const was = known.get(p.fullName);
      if (was?.source === 'curated') continue; // a curated project is one project, and the curated record wins
      // The project's own repositories are not screened by the model.
      const pending = !p.official && (!was || was.pending || (was.reviewedKey !== null && was.reviewedKey !== key));
      const fullName = p.fullName;
      run('upsert-project', { fullName, url: p.url, description: p.description, stars: p.stars, pushedAt: p.pushedAt, createdAt: p.createdAt ?? null, key, pending, source: p.official ? 'official' : 'discovered' });
      if (p.readme) run('set-readme', { fullName, key: p.readme.key, at: p.readme.pushedAt });
      run('link-owner', { fullName, owner });
      if (p.language) run('link-language', { fullName, language: p.language });
      if (p.topics?.length) run('link-topics', { fullName, topics: p.topics });
    }
    run('unlist-missing', { names: listings.map((p) => p.fullName) });
    run('touch-refresh', { at: fetchedAt });
  });
}

/** The repositories a person excluded, lowercased (GitHub's names compare case-insensitively). */
export function excludedNames(store: Store): Set<string> {
  return new Set(runQuery(store, 'excluded').map((r) => (r.fullName as string).toLowerCase()));
}

/** What the store knows of each project's README: the push it was read at and its key (null: none). */
export function knownReadmes(store: Store): Map<string, { pushedAt: string | null; key: string | null }> {
  const out = new Map<string, { pushedAt: string | null; key: string | null }>();
  for (const r of runQuery(store, 'readmes')) out.set(r.fullName, { pushedAt: r.pushedAt ?? null, key: r.key ?? null });
  return out;
}

/** What the review step must look at: listed projects never reviewed, or changed since their review. */
export function toReview(store: Store): ReviewItem[] {
  return runQuery(store, 'to-review').map((r) => ({ fullName: r.fullName, readme: '', description: r.description, topics: ((r.topics as string[] | null) ?? []).slice().sort() }));
}

/**
 * Records verdicts, in one transaction. A project reviewed is no longer pending. `hide` hides it
 * (as the model) unless a person has set `override`; `ok` shows it again only if the model was
 * what hid it, never when a person did.
 */
export function applyVerdicts(store: Store, verdicts: Verdict[], at: string): void {
  transaction(store, (run) => {
    for (const v of verdicts) {
      const cur = run('verdict-state', { fullName: v.fullName })[0];
      if (!cur) continue;
      let hidden = cur.hidden === true;
      let hiddenBy: string | null = cur.hiddenBy ?? null;
      if (v.verdict === 'hide' && cur.override !== true && !hidden) {
        hidden = true;
        hiddenBy = 'model';
      } else if (v.verdict === 'ok' && hidden && hiddenBy === 'model') {
        hidden = false;
        hiddenBy = null;
      }
      run('apply-verdict', {
        fullName: v.fullName,
        at,
        hidden,
        hiddenBy,
        reason: v.verdict === 'hide' ? v.reason : null,
        category: v.verdict === 'hide' ? v.category : null,
        summary: v.verdict === 'ok' ? v.summary : null,
      });
      // Themes: replaced on every review, unless a person set them by hand.
      run('clear-themes', { fullName: v.fullName });
      if (v.themes.length) run('add-themes', { fullName: v.fullName, themes: v.themes });
    }
  });
}

/** The projects the model has hidden, for the refresh log. */
export function hiddenByModel(store: Store): { fullName: string; category: string | null; reason: string | null }[] {
  return runQuery(store, 'hidden-by-model') as never;
}

export type Ranking = 'activity' | 'stars';
/** Whose repositories: the community's (the topic search) or the project's own (the organization). */
export type Scope = 'community' | 'official';

/**
 * The listed, not hidden projects of a scope (the community's by default) in the order of a ranking.
 * With `topics`, only those that carry any of them (a category selected by topic, ADR-0080), or, with
 * `created`, were created in that window of days, or are entries of the event (have a Devpost page).
 */
export function ranked(store: Store, by: Ranking, scope: Scope = 'community', topics?: string[], created?: { from: string; to: string }): Project[] {
  const rows = runQuery(store, `ranked-${by}`, { official: scope === 'official' });
  const want = topics && new Set(topics.map((t) => t.toLowerCase()));
  // Created within the window's UTC days, both ends included: an ISO timestamp compares with a day as text.
  const inWindow = (at: unknown) => !!created && typeof at === 'string' && at.slice(0, 10) >= created.from && at.slice(0, 10) <= created.to;
  // An event's own entry (it has its Devpost page) is in an event's category whatever its tags or dates.
  const entered = (p: Record<string, unknown>) => !!created && typeof p.devpostUrl === 'string';
  return rows
    .filter((p) => !want || ((p.topics as string[] | null) ?? []).some((t) => want.has(t.toLowerCase())) || inWindow(p.createdAt) || entered(p))
    .map(({ forkFullName, forkUrl, ...p }) => ({
      ...p,
      themes: ((p.themes as string[] | null) ?? []).slice().sort(),
      topics: ((p.topics as string[] | null) ?? []).slice().sort(),
      awards: ((p.awards as string[] | null) ?? []).slice().sort(),
      fork: forkFullName ? { fullName: forkFullName, url: forkUrl } : null,
    })) as Project[];
}

/** The curated repositories, a pair's fork included. */
export function curatedNames(store: Store): string[] {
  return runQuery(store, 'curated-names').map((r) => r.fullName as string);
}

/**
 * Brings the curated projects' stars, last push, language and topics in line with what GitHub says,
 * in one transaction. Their descriptions, kinds and notes are a person's and stay.
 */
export function refreshCurated(store: Store, found: Project[]): void {
  transaction(store, (run) => {
    for (const p of found) {
      const fullName = p.fullName;
      run('refresh-curated', { fullName, stars: p.stars, pushedAt: p.pushedAt, createdAt: p.createdAt ?? null });
      if (p.language) run('link-language', { fullName, language: p.language });
      if (p.topics?.length) run('link-topics', { fullName, topics: p.topics });
    }
  });
}

/** The day of the last refresh, or null for a store that has never been refreshed. */
export function fetchedAt(store: Store): string | null {
  return (runQuery(store, 'refresh-day')[0]?.at as string | undefined) ?? null;
}

export interface ThemeCount { id: string | null; count: number; sample: string[] }

/** `n` names spread evenly over a sorted list, so a sample shows the range and not just the first few. */
const spread = (names: string[], n: number): string[] => (names.length <= n ? names : Array.from({ length: n }, (_, i) => names[Math.floor((i * names.length) / n)]));

/**
 * How the shown community projects fall under the themes, for the run summary: each theme with its
 * count and a sample, most projects first, then the projects reviewed with no theme (`id: null`).
 * A project with two themes counts under both.
 */
export function themeSummary(store: Store, sample = 3): ThemeCount[] {
  const out: ThemeCount[] = runQuery(store, 'theme-counts').map((r) => {
    const names = ((r.names as string[] | null) ?? []).slice().sort();
    return { id: r.id as string, count: names.length, sample: spread(names, sample) };
  });
  out.sort((a, b) => b.count - a.count || String(a.id).localeCompare(String(b.id)));
  const none = runQuery(store, 'unthemed').map((r) => r.fullName as string);
  if (none.length) out.push({ id: null, count: none.length, sample: spread(none, sample) });
  return out;
}

/** Records, for each project read this run, the award badges its README points at ('award|owner/repo'); an empty list clears them. */
export function recordBadgeClaims(store: Store, claims: Map<string, string[]>): void {
  transaction(store, (run) => {
    for (const [fullName, list] of claims) run('set-badge-claims', { fullName, claims: list });
  });
}

/** The claims that do not hold up (projects-badges.ts), across every project that has any. */
export function badgeFlags(store: Store): BadgeFlag[] {
  return runQuery(store, 'badge-claims').flatMap((r) =>
    flagClaims(
      r.fullName,
      (r.claims as string[]).map((c) => ({ award: c.split('|')[0], repo: c.split('|')[1] })),
      r.awards as string[],
    ),
  );
}

/** The awards held by a project that is not shown any more (renamed, hidden, excluded or gone from the search): nobody sees them. */
export function unshownAwards(store: Store): { award: string; fullName: string }[] {
  return runQuery(store, 'awards').filter((r) => !r.shown).map((r) => ({ award: r.award as string, fullName: r.fullName as string }));
}

/** The badges to publish: one for each award held by a project that is shown, with its definition. */
export function heldBadges(store: Store): { def: AwardDef; fullName: string }[] {
  const defs = new Map(AWARDS.map((d) => [d.id, d]));
  return runQuery(store, 'awards')
    .filter((r) => r.shown && defs.has(r.award as string))
    .map((r) => ({ def: defs.get(r.award as string)!, fullName: r.fullName as string }));
}
