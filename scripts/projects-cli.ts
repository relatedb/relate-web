#!/usr/bin/env node
// The projects graph's command line (ADR-0078): `npm run projects -- <verb> ...`. A verb maps to one
// query file in src/lib/projects-queries/ and holds no Cypher of its own.
import { parseArgs } from 'node:util';
import { runQuery } from '../src/lib/projects-queries.ts';
import { openStore } from '../src/lib/projects-store.ts';

const USAGE = `usage: npm run projects -- <verb>
  exclude <owner/name> [--reason "why"]   keep a repository out of the collection (adds it if missing)
  include <owner/name>                    let an excluded repository back in
  excluded                                list the excluded repositories`;

const fail = (m: string): never => {
  console.error(`projects: ${m}\n${USAGE}`);
  process.exit(1);
};

const { positionals, values } = parseArgs({ allowPositionals: true, options: { reason: { type: 'string' } } });
const [verb, name] = positionals;
const needName = (): string => (name && /^[\w.-]+\/[\w.-]+$/.test(name) ? name : fail(`${verb} needs a repository as owner/name`));

const store = openStore();
// GitHub's names compare case-insensitively: act on the name as stored when there is one.
const stored = (n: string): string | undefined => runQuery(store, 'find', { fullName: n })[0]?.fullName as string | undefined;

if (verb === 'exclude') {
  const n = needName();
  const [row] = runQuery(store, 'exclude', { fullName: stored(n) ?? n, reason: values.reason ?? null });
  console.log(`excluded ${row.fullName}${values.reason ? `: ${values.reason}` : ''}`);
} else if (verb === 'include') {
  const n = stored(needName()) ?? fail(`${name} is not in the store`);
  runQuery(store, 'include', { fullName: n });
  console.log(`included ${n}; the next refresh lists and reviews it`);
} else if (verb === 'excluded') {
  const rows = runQuery(store, 'excluded');
  for (const r of rows) console.log(`${r.fullName}${r.reason ? `  ${r.reason}` : ''}`);
  if (!rows.length) console.log('no repository is excluded');
} else {
  fail(verb ? `unknown verb ${verb}` : 'a verb is needed');
}
