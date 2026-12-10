// The projects store (ADR-0076): the listed repositories as a relate graph, a directory store
// with the `json` codec so a refresh shows up as a diff in `git diff`. Node only: the refresh
// script, the /projects/ page at build and the tests share it.
//
//   (:Project {fullName, url, description, stars, pushedAt, listed, contentKey, reviewedKey?,
//              pending?, hidden?, hiddenBy?, hiddenReason?, override?, summary?, readmeKey?, readmePushedAt?,
//              reviewedReadmeKey?, themed?, themeOverride?, excluded?, excludedReason?})
//     -[:OWNED_BY]->(:Owner {login})
//     -[:WRITTEN_IN]->(:Language {name})
//     -[:TAGGED]->(:Topic {name})
//     -[:ABOUT]->(:Theme {id})      (at most two, set by the review; `themed` marks a project as labelled)
//   (:Refresh {id: 'latest', at})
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
// `excluded` is a person's decision to keep a repository out (ADR-0078, `npm run projects -- exclude`):
// the refresh does not fetch, read, review or list it, and never clears the flag. A project that was
// never discovered can be excluded in advance, as a stub holding only `fullName` and the flag.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import type { Project } from './projects.ts';
import type { ReviewItem, Verdict } from './projects-review.ts';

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

const SCHEMA = [
  'CREATE CONSTRAINT project_full_name IF NOT EXISTS FOR (p:Project) REQUIRE p.fullName IS UNIQUE',
  'CREATE CONSTRAINT owner_login IF NOT EXISTS FOR (o:Owner) REQUIRE o.login IS UNIQUE',
  'CREATE CONSTRAINT language_name IF NOT EXISTS FOR (l:Language) REQUIRE l.name IS UNIQUE',
  'CREATE CONSTRAINT topic_name IF NOT EXISTS FOR (t:Topic) REQUIRE t.name IS UNIQUE',
  'CREATE CONSTRAINT theme_id IF NOT EXISTS FOR (t:Theme) REQUIRE t.id IS UNIQUE',
];

/**
 * Brings the store in line with a refresh, in one transaction: every project in `listings` is
 * created or updated and marked listed; a project that is no longer there is marked unlisted, not
 * deleted, so its history stays. `hidden` is left alone.
 */
export const contentKey = (p: Pick<Project, 'fullName' | 'description' | 'topics'>): string =>
  createHash('sha256').update(JSON.stringify([p.fullName, p.description, p.topics ?? []])).digest('hex').slice(0, 16);

/**
 * Brings the store in line with a refresh, in one transaction: every project in `listings` is
 * created or updated and marked listed; a project that is no longer there is marked unlisted, not
 * deleted, so its history stays. A new project, and a reviewed one whose text changed, is marked
 * pending. `hidden` and `override` are left alone.
 */
export function upsert({ db, conn }: Store, all: Project[], fetchedAt: string): void {
  for (const s of SCHEMA) conn.query(s);
  const out = excludedNames({ db, conn });
  const listings = all.filter((p) => !out.has(p.fullName.toLowerCase()));
  const known = new Map<string, { reviewedKey: string | null; pending: boolean }>();
  for (const r of conn.query('MATCH (p:Project) RETURN p.fullName AS n, p.reviewedKey AS rk, p.pending AS pending').rows) {
    known.set(r.n as string, { reviewedKey: (r.rk as string | null) ?? null, pending: r.pending === true });
  }
  conn.begin();
  try {
    for (const p of listings) {
      const owner = p.fullName.split('/')[0];
      const key = contentKey(p);
      const was = known.get(p.fullName);
      // The project's own repositories are not screened by the model.
      const pending = !p.official && (!was || was.pending || (was.reviewedKey !== null && was.reviewedKey !== key));
      const args = { fullName: p.fullName, url: p.url, description: p.description, stars: p.stars, pushedAt: p.pushedAt, owner, language: p.language, topics: p.topics ?? [], key, pending, official: p.official === true };
      conn.query(
        `MERGE (p:Project {fullName: $fullName})
         SET p.url = $url, p.description = $description, p.stars = $stars, p.pushedAt = $pushedAt, p.listed = true, p.contentKey = $key, p.pending = $pending, p.official = $official
         WITH p
         OPTIONAL MATCH (p)-[old:OWNED_BY|WRITTEN_IN|TAGGED]->() DELETE old`,
        args,
      );
      if (p.readme) conn.query('MATCH (p:Project {fullName: $fullName}) SET p.readmeKey = $key, p.readmePushedAt = $at', { fullName: p.fullName, key: p.readme.key, at: p.readme.pushedAt });
      conn.query('MATCH (p:Project {fullName: $fullName}) MERGE (o:Owner {login: $owner}) MERGE (p)-[:OWNED_BY]->(o)', args);
      if (p.language) conn.query('MATCH (p:Project {fullName: $fullName}) MERGE (l:Language {name: $language}) MERGE (p)-[:WRITTEN_IN]->(l)', args);
      if (args.topics.length) conn.query('MATCH (p:Project {fullName: $fullName}) UNWIND $topics AS t MERGE (n:Topic {name: t}) MERGE (p)-[:TAGGED]->(n)', args);
    }
    conn.query('MATCH (p:Project) WHERE NOT p.fullName IN $names SET p.listed = false', { names: listings.map((p) => p.fullName) });
    conn.query("MERGE (r:Refresh {id: 'latest'}) SET r.at = $at", { at: fetchedAt });
    conn.commit();
  } catch (e) {
    conn.rollback();
    throw e;
  }
  db.checkpoint();
}

/** The repositories a person excluded, lowercased (GitHub's names compare case-insensitively). */
export function excludedNames({ conn }: Store): Set<string> {
  return new Set(conn.query('MATCH (p:Project) WHERE coalesce(p.excluded, false) RETURN p.fullName AS n').rows.map((r) => (r.n as string).toLowerCase()));
}

/** What the store knows of each project's README: the push it was read at and its key (null: none). */
export function knownReadmes({ conn }: Store): Map<string, { pushedAt: string | null; key: string | null }> {
  const out = new Map<string, { pushedAt: string | null; key: string | null }>();
  for (const r of conn.query('MATCH (p:Project) RETURN p.fullName AS n, p.readmePushedAt AS at, p.readmeKey AS key').rows) {
    out.set(r.n as string, { pushedAt: (r.at as string | null) ?? null, key: (r.key as string | null) ?? null });
  }
  return out;
}

/** What the review step must look at: listed projects never reviewed, or changed since their review. */
export function toReview({ conn }: Store): ReviewItem[] {
  const { rows } = conn.query(
    `MATCH (p:Project) WHERE p.listed AND coalesce(p.official, false) = false AND (p.reviewedKey IS NULL OR p.reviewedKey <> p.contentKey OR (coalesce(p.themed, false) = false AND coalesce(p.themeOverride, false) = false) OR coalesce(p.reviewedReadmeKey, '') <> coalesce(p.readmeKey, ''))
     OPTIONAL MATCH (p)-[:TAGGED]->(t:Topic)
     WITH p, collect(t.name) AS topics
     RETURN p.fullName AS fullName, p.description AS description, topics ORDER BY fullName`,
  );
  return rows.map((r) => ({ fullName: r.fullName as string, readme: '', description: r.description as string, topics: ((r.topics as unknown as string[] | null) ?? []).slice().sort() }));
}

/**
 * Records verdicts, in one transaction. A project reviewed is no longer pending. `hide` hides it
 * (as the model) unless a person has set `override`; `ok` shows it again only if the model was
 * what hid it, never when a person did.
 */
export function applyVerdicts({ db, conn }: Store, verdicts: Verdict[], at: string): void {
  conn.begin();
  try {
    for (const v of verdicts) {
      const cur = conn.query('MATCH (p:Project {fullName: $f}) RETURN p.hidden AS hidden, p.hiddenBy AS by, p.override AS override', { f: v.fullName }).rows[0];
      if (!cur) continue;
      let hidden = cur.hidden === true;
      let by = (cur.by as string | null) ?? null;
      if (v.verdict === 'hide' && cur.override !== true && !hidden) {
        hidden = true;
        by = 'model';
      } else if (v.verdict === 'ok' && hidden && by === 'model') {
        hidden = false;
        by = null;
      }
      conn.query(
        `MATCH (p:Project {fullName: $f})
         SET p.reviewedKey = p.contentKey, p.reviewedAt = $at, p.pending = false, p.hidden = $hidden, p.hiddenBy = $by,
             p.hiddenReason = $reason, p.reviewCategory = $category, p.summary = $summary, p.reviewedReadmeKey = p.readmeKey`,
        { f: v.fullName, at, hidden, by, reason: v.verdict === 'hide' ? v.reason : null, category: v.verdict === 'hide' ? v.category : null, summary: v.verdict === 'ok' ? v.summary : null },
      );
      // Themes: replaced on every review, unless a person set them by hand.
      conn.query(
        `MATCH (p:Project {fullName: $f}) WHERE coalesce(p.themeOverride, false) = false
         SET p.themed = true
         WITH p OPTIONAL MATCH (p)-[old:ABOUT]->() DELETE old`,
        { f: v.fullName },
      );
      if (v.themes.length) {
        conn.query(
          `MATCH (p:Project {fullName: $f}) WHERE coalesce(p.themeOverride, false) = false
           UNWIND $themes AS t MERGE (n:Theme {id: t}) MERGE (p)-[:ABOUT]->(n)`,
          { f: v.fullName, themes: v.themes },
        );
      }
    }
    conn.commit();
  } catch (e) {
    conn.rollback();
    throw e;
  }
  db.checkpoint();
}

/** The projects the model has hidden, for the refresh log. */
export function hiddenByModel({ conn }: Store): { fullName: string; category: string | null; reason: string | null }[] {
  return conn.query("MATCH (p:Project) WHERE p.hidden AND p.hiddenBy = 'model' RETURN p.fullName AS fullName, p.reviewCategory AS category, p.hiddenReason AS reason ORDER BY fullName").rows as never;
}

export type Ranking = 'activity' | 'stars';
/** Whose repositories: the community's (the topic search) or the project's own (the organization). */
export type Scope = 'community' | 'official';

const ORDER: Record<Ranking, string> = {
  activity: 'pushedAt DESC, stars DESC, fullName',
  stars: 'stars DESC, pushedAt DESC, fullName',
};

/** The listed, not hidden projects of a scope (the community's by default) in the order of a ranking. */
export function ranked({ conn }: Store, by: Ranking, scope: Scope = 'community'): Project[] {
  const { rows } = conn.query(
    `MATCH (p:Project) WHERE p.listed AND coalesce(p.hidden, false) = false AND coalesce(p.pending, false) = false AND coalesce(p.official, false) = $official
     OPTIONAL MATCH (p)-[:WRITTEN_IN]->(l:Language)
     OPTIONAL MATCH (p)-[:ABOUT]->(th:Theme)
     WITH p, l, collect(th.id) AS themes
     RETURN p.fullName AS fullName, p.url AS url, p.description AS description, p.stars AS stars, l.name AS language, p.pushedAt AS pushedAt, p.summary AS summary, themes
     ORDER BY ${ORDER[by]}`,
    { official: scope === 'official' },
  );
  return (rows as unknown as (Project & { themes: string[] | null })[]).map((p) => ({ ...p, themes: (p.themes ?? []).slice().sort() }));
}

/** The day of the last refresh, or null for a store that has never been refreshed. */
export function fetchedAt({ conn }: Store): string | null {
  const { rows } = conn.query("MATCH (r:Refresh {id: 'latest'}) RETURN r.at AS at");
  return (rows[0]?.at as string | undefined) ?? null;
}

export interface ThemeCount { id: string | null; count: number; sample: string[] }

/** `n` names spread evenly over a sorted list, so a sample shows the range and not just the first few. */
const spread = (names: string[], n: number): string[] => (names.length <= n ? names : Array.from({ length: n }, (_, i) => names[Math.floor((i * names.length) / n)]));

/**
 * How the shown community projects fall under the themes, for the run summary: each theme with its
 * count and a sample, most projects first, then the projects reviewed with no theme (`id: null`).
 * A project with two themes counts under both.
 */
export function themeSummary({ conn }: Store, sample = 3): ThemeCount[] {
  const shown = "p.listed AND coalesce(p.hidden, false) = false AND coalesce(p.pending, false) = false AND coalesce(p.official, false) = false";
  const rows = conn.query(`MATCH (p:Project)-[:ABOUT]->(t:Theme) WHERE ${shown} RETURN t.id AS id, collect(p.fullName) AS names`).rows;
  const out: ThemeCount[] = rows.map((r) => {
    const names = ((r.names as unknown as string[]) ?? []).slice().sort();
    return { id: r.id as string, count: names.length, sample: spread(names, sample) };
  });
  out.sort((a, b) => b.count - a.count || String(a.id).localeCompare(String(b.id)));
  const none = conn.query(`MATCH (p:Project) WHERE ${shown} AND coalesce(p.themed, false) = true AND NOT (p)-[:ABOUT]->(:Theme) RETURN p.fullName AS n ORDER BY n`).rows.map((r) => r.n as string);
  if (none.length) out.push({ id: null, count: none.length, sample: spread(none, sample) });
  return out;
}

