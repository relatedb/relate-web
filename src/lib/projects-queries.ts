// The projects graph's queries (ADR-0078): `.cypher` files in src/lib/projects-queries/, one
// statement each, found from the working directory as the store is. A header of `//` lines
// describes the statement:
//
//   // name: <file name> :read | :write
//   // <free prose, the description>
//   // @param <name> <type> <description>      a type ending in `?` may be left out
//   // @returns <column> <type> <description>
//
// A file runs as it stands under `relate query --database <store> --param name=value < file.cypher`.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Store } from './projects-store.ts';

export const QUERIES_DIR = join(process.cwd(), 'src', 'lib', 'projects-queries');

export interface Field { name: string; type: string; description: string }
export interface Query {
  name: string;
  mode: 'read' | 'write';
  description: string;
  params: Field[];
  returns: Field[];
  cypher: string;
}

/** Reads a query file; throws on a header that does not follow the grammar or a body that is not one statement. */
export function parseQuery(text: string, file: string): Query {
  const lines = text.split('\n');
  const head: string[] = [];
  let i = 0;
  while (i < lines.length && lines[i].startsWith('//')) head.push(lines[i++].slice(2).trim());
  const first = /^name:\s*(\S+)\s+:(read|write)$/.exec(head[0] ?? '');
  if (!first) throw new Error(`${file}: the first line must be "// name: <file name> :read|:write"`);
  if (`${first[1]}.cypher` !== file) throw new Error(`${file}: header names it ${first[1]}`);
  const query: Query = { name: first[1], mode: first[2] as 'read' | 'write', description: '', params: [], returns: [], cypher: '' };
  const prose: string[] = [];
  for (const h of head.slice(1)) {
    const tag = /^@(param|returns)\s+(\S+)\s+(\S+)\s*(.*)$/.exec(h);
    if (tag) (tag[1] === 'param' ? query.params : query.returns).push({ name: tag[2], type: tag[3], description: tag[4] });
    else if (h.startsWith('@')) throw new Error(`${file}: unknown tag in "${h}"`);
    else prose.push(h);
  }
  query.description = prose.join(' ').trim();
  query.cypher = lines.slice(i).join('\n').trim().replace(/;$/, '').trim();
  if (!query.cypher) throw new Error(`${file}: no statement`);
  if (query.cypher.includes(';') || query.cypher.split('\n').some((l) => l.trimStart().startsWith('//') )) throw new Error(`${file}: a file holds one statement and no comments after the header`);
  return query;
}

export const loadQuery = (name: string): Query => parseQuery(readFileSync(join(QUERIES_DIR, `${name}.cypher`), 'utf8'), `${name}.cypher`);

export const queryNames = (): string[] => readdirSync(QUERIES_DIR).filter((f) => f.endsWith('.cypher')).map((f) => f.slice(0, -7)).sort();

/** Runs a query with named arguments: every parameter given unless its type ends in `?`, none unknown. A write is one transaction, checkpointed. */
export function runQuery(store: Store, name: string, args: Record<string, string | number | boolean | null> = {}) {
  const q = loadQuery(name);
  for (const p of q.params) if (!(p.name in args) && !p.type.endsWith('?')) throw new Error(`${name}: missing argument ${p.name}`);
  for (const a of Object.keys(args)) if (!q.params.some((p) => p.name === a)) throw new Error(`${name}: unknown argument ${a}`);
  const bound = Object.fromEntries(q.params.map((p) => [p.name, args[p.name] ?? null]));
  if (q.mode === 'read') return store.conn.query(q.cypher, bound).rows;
  store.conn.begin();
  try {
    const rows = store.conn.query(q.cypher, bound).rows;
    store.conn.commit();
    store.db.checkpoint();
    return rows;
  } catch (e) {
    store.conn.rollback();
    throw e;
  }
}
