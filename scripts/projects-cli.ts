#!/usr/bin/env node
// The projects graph's command line (ADR-0078): `npm run projects -- <verb> ...`; the verbs are in
// src/lib/projects-verbs.ts and each runs query files from src/lib/projects-queries/.
import { parseArgs } from 'node:util';
import { lookupRepo } from '../src/lib/projects-lookup.ts';
import { openStore } from '../src/lib/projects-store.ts';
import { runVerb, UsageError, USAGE } from '../src/lib/projects-verbs.ts';

const { positionals, values } = parseArgs({ allowPositionals: true, options: { reason: { type: 'string' }, only: { type: 'string' }, kind: { type: 'string' }, note: { type: 'string' }, docs: { type: 'string' }, fork: { type: 'string' } } });
const [verb, name, ...rest] = positionals;
const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'relate-web-projects', ...(token ? { Authorization: `Bearer ${token}` } : {}) };

try {
  const lines = await runVerb(openStore(), { verb, name: verb === 'list' || verb === 'excluded' ? undefined : name, rest, reason: values.reason, only: values.only, kind: values.kind, note: values.note, docs: values.docs, fork: values.fork }, { lookup: (n) => lookupRepo(n, headers) });
  for (const l of lines) console.log(l);
} catch (e) {
  console.error(`projects: ${(e as Error).message}${e instanceof UsageError ? `\n${USAGE}` : ''}`);
  process.exit(1);
}
