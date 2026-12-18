// The verbs of `npm run projects -- <verb>` (ADR-0078). A verb picks query files and checks what a
// file cannot (who owns a field, the GitHub lookup); it holds no Cypher. Each returns the lines to print.
import { readFileSync } from 'node:fs';
import { readSubmissions } from './projects-devpost.ts';
import { runQuery, transaction } from './projects-queries.ts';
import { contentKey, type Store } from './projects-store.ts';
import { AWARDS, COLLECTIONS, CATEGORY_IDS, KINDS, type Kind, type Project } from './projects.ts';

export const USAGE = `usage: npm run projects -- <verb> [owner/name] [options]
  add <owner/name> --kind integration|tool|app [--note "how it supports relate"] [--docs <url>] [--fork <owner/fork>]
                                        add a repository on purpose, read from GitHub (updates it if stored); a fork
                                        that maintains the integration is added with it as one entry
  devpost <export.csv> <event>          read a Devpost export (its public columns only): each submission's repository takes part in
                                        the event (its Devpost page on the edge), and gets its video and places to try it; a
                                        repository not stored is added as an app
  participate <owner/name> <event> [url]  record that a project took part in an event, with the address of its entry
  unparticipate <owner/name> <event>    take it out
  list [--only shown|hidden|pending|excluded|curated|official]   the stored projects (default: shown)
  show <owner/name>                     one project's fields and edges
  set <owner/name> <field>=<value>...   summary, category=<id> (empty: none), featured=true|false, kind, videos=, publications= (each <url>,<url>); note, docs, description (an added project only)
  remove <owner/name>                   delete an added project; exclude a discovered one
  exclude <owner/name> [--reason "why"] keep a repository out for good (adds a stub if missing)
  include <owner/name>                  let an excluded repository back in
  excluded                              list the excluded repositories
  award <owner/name> <award-id>         give a project an award (a ranked place is held by one project)
  unaward <owner/name> <award-id>       take it away
  awards                                list the awards held`;

export interface Args { verb?: string; name?: string; rest: string[]; reason?: string; only?: string; kind?: string; note?: string; docs?: string; fork?: string }
export interface Deps { lookup(fullName: string): Promise<Project> }

export class UsageError extends Error {}

const NAME = /^[\w.-]+\/[\w.-]+$/;
const ONLY = ['shown', 'hidden', 'pending', 'excluded', 'curated', 'official'];
const REFRESH_OWNED = 'url, stars, pushedAt, createdAt, homepage, language, topics, and for a discovered project the description';

const eventId = (id?: string): string => COLLECTIONS.find((c) => c.event === id)?.event ?? (() => { throw new UsageError(`the event is one of ${COLLECTIONS.map((c) => c.event).join(', ')}`); })();

const awardDef = (id?: string) => AWARDS.find((d) => d.id === id) ?? (() => { throw new UsageError(`the award is one of ${AWARDS.map((d) => d.id).join(', ')}`); })();

const needName = (a: Args): string => {
  if (!a.name || !NAME.test(a.name)) throw new UsageError(`${a.verb} needs a repository as owner/name`);
  return a.name;
};

/** The project as stored, found ignoring case (GitHub's names compare so). */
const find = (store: Store, name: string) => runQuery(store, 'find', { fullName: name })[0] as { fullName: string; excluded: boolean; source: string } | undefined;
const must = (store: Store, name: string) => find(store, name) ?? (() => { throw new UsageError(`${name} is not in the store`); })();

export async function runVerb(store: Store, a: Args, deps: Deps): Promise<string[]> {
  switch (a.verb) {
    case 'add': {
      const name = needName(a);
      if (!a.kind || !(KINDS as readonly string[]).includes(a.kind)) throw new UsageError(`add needs --kind ${KINDS.join('|')}`);
      if (a.fork && !NAME.test(a.fork)) throw new UsageError('--fork needs a repository as owner/name');
      const kind = a.kind as Kind;
      const [p, fork] = await Promise.all([deps.lookup(name), a.fork ? deps.lookup(a.fork) : undefined]);
      const stored = (n: string) => find(store, n)?.fullName ?? n; // keep the stored spelling: no duplicate by case
      const put = (run: (q: string, args: Record<string, string | number | boolean | null | string[]>) => unknown, r: Project, note: string | null) => {
        const fullName = stored(r.fullName);
        run('add', { fullName, url: r.url, description: r.description, stars: r.stars, pushedAt: r.pushedAt, createdAt: r.createdAt ?? null, homepage: r.homepage ?? null, key: contentKey({ ...r, fullName }), kind, note, docsUrl: a.docs ?? null });
        run('link-owner', { fullName, owner: fullName.split('/')[0] });
        if (r.language) run('link-language', { fullName, language: r.language });
        if (r.topics?.length) run('link-topics', { fullName, topics: r.topics });
        return fullName;
      };
      let upstream = '';
      transaction(store, (run) => {
        upstream = put(run, p, a.note ?? null);
        if (fork) run('link-fork', { fullName: upstream, fork: put(run, fork, null) });
      });
      return [`added ${upstream}${fork ? ` with its fork ${stored(fork.fullName)}` : ''} as ${kind}: listed now, and reviewed for its category by the next refresh`];
    }
    case 'devpost': {
      if (!a.name) throw new UsageError('devpost needs the path of a Devpost export and an event');
      const event = eventId(a.rest[0]);
      runQuery(store, 'schema-event');
      const { submissions, skipped } = readSubmissions(readFileSync(a.name, 'utf8'));
      const missing = submissions.filter((s) => !find(store, s.fullName));
      const added = new Map<string, Project>();
      const failed: string[] = [];
      for (const s of missing) {
        try { added.set(s.fullName.toLowerCase(), await deps.lookup(s.fullName)); } catch (e) { failed.push(`${s.fullName}: ${(e as Error).message}`); }
      }
      let set = 0;
      transaction(store, (run) => {
        for (const s of submissions) {
          const r = added.get(s.fullName.toLowerCase());
          if (r) {
            run('add', { fullName: r.fullName, url: r.url, description: r.description, stars: r.stars, pushedAt: r.pushedAt, createdAt: r.createdAt ?? null, homepage: r.homepage ?? null, key: contentKey({ ...r, fullName: r.fullName }), kind: 'app', note: null, docsUrl: null });
            run('link-owner', { fullName: r.fullName, owner: r.fullName.split('/')[0] });
            if (r.language) run('link-language', { fullName: r.fullName, language: r.language });
            if (r.topics?.length) run('link-topics', { fullName: r.fullName, topics: r.topics });
          }
          const fullName = r?.fullName ?? find(store, s.fullName)?.fullName;
          if (!fullName) continue;
          run('participate', { fullName, event, url: s.entryUrl });
          run('set-videos', { fullName, videos: s.videos });
          set++;
        }
      });
      return [`${set} of ${submissions.length} submissions recorded as entries of ${event} (${skipped} rows had no GitHub repository)`, `${added.size} repositories added as apps; they are reviewed for its category by the next refresh`, ...failed.map((f) => `not added: ${f}`)];
    }
    case 'participate': {
      const cur = must(store, needName(a));
      const event = eventId(a.rest[0]);
      const url = a.rest[1] ?? '';
      if (url && !/^https?:\/\/\S+$/.test(url)) throw new UsageError('the entry is a web address');
      runQuery(store, 'schema-event');
      runQuery(store, 'participate', { fullName: cur.fullName, event, url });
      return [`${cur.fullName} took part in ${event}`];
    }
    case 'unparticipate': {
      const cur = must(store, needName(a));
      runQuery(store, 'unparticipate', { fullName: cur.fullName, event: eventId(a.rest[0]) });
      return [`${cur.fullName} did not take part in ${eventId(a.rest[0])}`];
    }
    case 'list': {
      const only = a.only ?? 'shown';
      if (!ONLY.includes(only)) throw new UsageError(`--only is one of ${ONLY.join(', ')}`);
      const keep: Record<string, (r: Record<string, unknown>) => boolean> = {
        shown: (r) => !!r.listed && !r.hidden && !r.pending && !r.excluded,
        hidden: (r) => !!r.hidden, pending: (r) => !!r.pending, excluded: (r) => !!r.excluded, curated: (r) => r.source === 'curated', official: (r) => r.source === 'official',
      };
      const rows = runQuery(store, 'list').filter(keep[only]);
      return [...rows.map((r) => `${r.fullName}  ${r.stars ?? '-'}★${['hidden', 'pending', 'excluded'].filter((f) => r[f]).map((f) => `  ${f}`).join('')}${r.source === 'curated' ? '  curated' : ''}${r.kind !== 'app' ? `  ${r.kind}` : ''}`), `${rows.length} ${only}`];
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
          if (cur.source !== 'curated') throw new UsageError(`${cur.fullName} was discovered, so its description is GitHub's, read by the refresh`);
          runQuery(store, 'set-description', { fullName: cur.fullName, description: value });
        } else if (field === 'kind') {
          if (!(KINDS as readonly string[]).includes(value)) throw new UsageError(`kind is one of ${KINDS.join(', ')}`);
          runQuery(store, 'set-kind', { fullName: cur.fullName, kind: value });
        } else if (field === 'note' || field === 'docs') {
          if (cur.source !== 'curated') throw new UsageError(`${field} is for an added project; ${cur.fullName} was not added on purpose`);
          if (field === 'note') runQuery(store, 'set-note', { fullName: cur.fullName, note: value || null });
          else runQuery(store, 'set-docs', { fullName: cur.fullName, docsUrl: value || null });
        } else if (field === 'publications' || field === 'videos') {
          const urls = value.split(',').map((u) => u.trim()).filter(Boolean);
          const bad = urls.filter((u) => !/^https?:\/\/\S+$/.test(u));
          if (bad.length) throw new UsageError(`${field} are web addresses, comma-separated; not ${bad.join(', ')}`);
          runQuery(store, `set-${field}`, { fullName: cur.fullName, [field]: urls });
        } else if (field === 'featured') {
          if (value !== 'true' && value !== 'false') throw new UsageError('featured is true or false');
          runQuery(store, 'set-featured', { fullName: cur.fullName, featured: value === 'true' });
        } else if (field === 'category') {
          const category = value.trim();
          if (category && !CATEGORY_IDS.includes(category)) throw new UsageError(`unknown category ${category}; the categories are ${CATEGORY_IDS.join(', ')}`);
          transaction(store, (run) => {
            run('pin-category-clear', { fullName: cur.fullName });
            if (category) run('pin-category-add', { fullName: cur.fullName, category });
          });
        } else throw new UsageError(`${field} cannot be set; set takes summary, category, featured, kind, videos, publications, and for an added project note, docs and description. Refresh-owned: ${REFRESH_OWNED}`);
        out.push(`set ${field} of ${cur.fullName}`);
      }
      return out;
    }
    case 'remove': {
      const cur = must(store, needName(a));
      if (cur.source === 'curated') {
        transaction(store, (run) => {
          run('remove-fork', { fullName: cur.fullName });
          run('remove', { fullName: cur.fullName });
        });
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
    case 'award': {
      const cur = must(store, needName(a));
      const def = awardDef(a.rest[0]);
      const held = runQuery(store, 'awards').filter((r) => r.award === def.id);
      if (def.rank !== undefined && held.some((r) => r.fullName !== cur.fullName)) throw new UsageError(`${def.title} of ${def.event} is held by ${held[0].fullName}; unaward it first`);
      runQuery(store, 'award', { fullName: cur.fullName, award: def.id, event: def.event, title: def.title, rank: def.rank ?? null });
      const shown = runQuery(store, 'awards').find((r) => r.award === def.id && r.fullName === cur.fullName)?.shown;
      return [`${cur.fullName}: ${def.title} (${def.event})`, ...(shown ? [] : [`warning: ${cur.fullName} is not shown (hidden, excluded, pending or unlisted), so nobody sees the award`])];
    }
    case 'unaward': {
      const cur = must(store, needName(a));
      const def = awardDef(a.rest[0]);
      runQuery(store, 'unaward', { fullName: cur.fullName, award: def.id });
      return [`${cur.fullName}: ${def.title} (${def.event}) taken away`];
    }
    case 'awards': {
      const rows = runQuery(store, 'awards');
      return rows.length ? rows.map((r) => `${r.award}  ${r.fullName}${r.shown ? '' : '  (not shown)'}`) : ['no award is held'];
    }
    case 'excluded': {
      const rows = runQuery(store, 'excluded');
      return rows.length ? rows.map((r) => `${r.fullName}${r.reason ? `  ${r.reason}` : ''}`) : ['no repository is excluded'];
    }
    default:
      throw new UsageError(a.verb ? `unknown verb ${a.verb}` : 'a verb is needed');
  }
}
