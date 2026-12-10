// The verbs of `npm run projects -- <verb>` (ADR-0078). A verb picks query files and checks what a
// file cannot (who owns a field, the GitHub lookup); it holds no Cypher. Each returns the lines to print.
import { runQuery, transaction } from './projects-queries.ts';
import { contentKey, type Store } from './projects-store.ts';
import { THEME_IDS, THEMES_MAX, type Project } from './projects.ts';

export const USAGE = `usage: npm run projects -- <verb> [owner/name] [options]
  add <owner/name>                      add a repository on purpose, read from GitHub (updates it if stored)
  list [--only shown|hidden|pending|excluded|curated|official]   the stored projects (default: shown)
  show <owner/name>                     one project's fields and edges
  set <owner/name> <field>=<value>...   summary=<text>, description=<text> (an added project only), themes=<id>,<id>
  remove <owner/name>                   delete an added project; exclude a discovered one
  exclude <owner/name> [--reason "why"] keep a repository out for good (adds a stub if missing)
  include <owner/name>                  let an excluded repository back in
  excluded                              list the excluded repositories`;

export interface Args { verb?: string; name?: string; rest: string[]; reason?: string; only?: string }
export interface Deps { lookup(fullName: string): Promise<Project> }

export class UsageError extends Error {}

const NAME = /^[\w.-]+\/[\w.-]+$/;
const ONLY = ['shown', 'hidden', 'pending', 'excluded', 'curated', 'official'];
const REFRESH_OWNED = 'url, stars, pushedAt, language, topics, and for a discovered project the description';

const needName = (a: Args): string => {
  if (!a.name || !NAME.test(a.name)) throw new UsageError(`${a.verb} needs a repository as owner/name`);
  return a.name;
};

/** The project as stored, found ignoring case (GitHub's names compare so). */
const find = (store: Store, name: string) => runQuery(store, 'find', { fullName: name })[0] as { fullName: string; excluded: boolean; curated: boolean } | undefined;
const must = (store: Store, name: string) => find(store, name) ?? (() => { throw new UsageError(`${name} is not in the store`); })();

export async function runVerb(store: Store, a: Args, deps: Deps): Promise<string[]> {
  switch (a.verb) {
    case 'add': {
      const p = await deps.lookup(needName(a));
      const fullName = find(store, p.fullName)?.fullName ?? p.fullName; // keep the stored spelling: no duplicate by case
      transaction(store, (run) => {
        run('add', { fullName, url: p.url, description: p.description, stars: p.stars, pushedAt: p.pushedAt, key: contentKey({ ...p, fullName }) });
        run('link-owner', { fullName, owner: fullName.split('/')[0] });
        if (p.language) run('link-language', { fullName, language: p.language });
        if (p.topics?.length) run('link-topics', { fullName, topics: p.topics });
      });
      return [`added ${fullName}: listed now, and reviewed for themes by the next refresh`];
    }
    case 'list': {
      const only = a.only ?? 'shown';
      if (!ONLY.includes(only)) throw new UsageError(`--only is one of ${ONLY.join(', ')}`);
      const keep: Record<string, (r: Record<string, unknown>) => boolean> = {
        shown: (r) => !!r.listed && !r.hidden && !r.pending && !r.excluded,
        hidden: (r) => !!r.hidden, pending: (r) => !!r.pending, excluded: (r) => !!r.excluded, curated: (r) => !!r.curated, official: (r) => !!r.official,
      };
      const rows = runQuery(store, 'list').filter(keep[only]);
      return [...rows.map((r) => `${r.fullName}  ${r.stars ?? '-'}★${['hidden', 'pending', 'excluded', 'curated'].filter((f) => r[f]).map((f) => `  ${f}`).join('')}`), `${rows.length} ${only}`];
    }
    case 'show': {
      const { fullName } = must(store, needName(a));
      const r = runQuery(store, 'show', { fullName })[0];
      return Object.entries(r).filter(([, v]) => v !== null && v !== false && !(Array.isArray(v) && !v.length)).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.slice().sort().join(', ') : v}`);
    }
    case 'set': {
      const cur = must(store, needName(a));
      if (!a.rest.length) throw new UsageError('set needs <field>=<value>');
      const out: string[] = [];
      for (const pair of a.rest) {
        const eq = pair.indexOf('=');
        const field = eq < 0 ? pair : pair.slice(0, eq);
        const value = eq < 0 ? '' : pair.slice(eq + 1);
        if (field === 'summary') runQuery(store, 'set-summary', { fullName: cur.fullName, summary: value || null });
        else if (field === 'description') {
          if (!cur.curated) throw new UsageError(`${cur.fullName} was discovered, so its description is GitHub's, read by the refresh`);
          runQuery(store, 'set-description', { fullName: cur.fullName, description: value });
        } else if (field === 'themes') {
          const themes = value.split(',').map((t) => t.trim()).filter(Boolean);
          const bad = themes.filter((t) => !THEME_IDS.includes(t));
          if (bad.length) throw new UsageError(`unknown theme ${bad.join(', ')}; the themes are ${THEME_IDS.join(', ')}`);
          if (themes.length > THEMES_MAX) throw new UsageError(`at most ${THEMES_MAX} themes`);
          transaction(store, (run) => {
            run('pin-themes-clear', { fullName: cur.fullName });
            if (themes.length) run('pin-themes-add', { fullName: cur.fullName, themes });
          });
        } else throw new UsageError(`${field} cannot be set; set takes summary, description (an added project) and themes. Refresh-owned: ${REFRESH_OWNED}`);
        out.push(`set ${field} of ${cur.fullName}`);
      }
      return out;
    }
    case 'remove': {
      const cur = must(store, needName(a));
      if (cur.curated) {
        runQuery(store, 'remove', { fullName: cur.fullName });
        return [`removed ${cur.fullName}`];
      }
      runQuery(store, 'exclude', { fullName: cur.fullName, reason: a.reason ?? 'removed' });
      return [`excluded ${cur.fullName}: it was discovered, and the next refresh would bring a deleted one back`];
    }
    case 'exclude': {
      const name = needName(a);
      const { fullName } = find(store, name) ?? { fullName: name }; // act on the name as stored when there is one
      runQuery(store, 'exclude', { fullName, reason: a.reason ?? null });
      return [`excluded ${fullName}${a.reason ? `: ${a.reason}` : ''}`];
    }
    case 'include': {
      const { fullName } = must(store, needName(a));
      runQuery(store, 'include', { fullName });
      return [`included ${fullName}; the next refresh lists and reviews it`];
    }
    case 'excluded': {
      const rows = runQuery(store, 'excluded');
      return rows.length ? rows.map((r) => `${r.fullName}${r.reason ? `  ${r.reason}` : ''}`) : ['no repository is excluded'];
    }
    default:
      throw new UsageError(a.verb ? `unknown verb ${a.verb}` : 'a verb is needed');
  }
}
