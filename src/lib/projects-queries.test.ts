import test from 'node:test';
import assert from 'node:assert/strict';
import { loadQuery, parseQuery, queryNames, runQuery } from './projects-queries.ts';
import { applyVerdicts, excludedNames, openStore, ranked, toReview, upsert, type Store } from './projects-store.ts';
import { runVerb, UsageError, type Args } from './projects-verbs.ts';
import { select, type Project, type RawRepo } from './projects.ts';

const repo = (full_name: string): RawRepo => ({
  full_name,
  html_url: `https://github.com/${full_name}`,
  description: 'A graph thing',
  stargazers_count: 1,
  language: null,
  pushed_at: '2026-11-01T00:00:00Z',
  fork: false,
  archived: false,
  owner: { login: full_name.split('/')[0] },
});

const WRITES = /\b(CREATE|MERGE|SET|DELETE|REMOVE)\b/i;

test('every query file has a header that matches its statement', () => {
  const names = queryNames();
  assert.ok(names.length > 0);
  for (const n of names) {
    const q = loadQuery(n);
    assert.equal(WRITES.test(q.cypher), q.mode === 'write', `${n}: mode ${q.mode} against the statement`);
    const used = new Set([...q.cypher.matchAll(/\$(\w+)/g)].map((m) => m[1]));
    assert.deepEqual([...used].sort(), q.params.map((p) => p.name).sort(), `${n}: @param against the parameters used`);
    for (const r of q.returns) assert.match(q.cypher, new RegExp(`AS ${r.name}\\b`), `${n}: @returns ${r.name} is not a column`);
    if (q.mode === 'read') assert.ok(q.returns.length > 0, `${n}: a read declares its columns`);
  }
});

test('parseQuery refuses a bad header, no statement and two statements', () => {
  assert.throws(() => parseQuery('MATCH (p) RETURN p', 'a.cypher'), /first line/);
  assert.throws(() => parseQuery('// name: b :read\nMATCH (p) RETURN p', 'a.cypher'), /names it b/);
  assert.throws(() => parseQuery('// name: a :read\n// @bogus x', 'a.cypher'), /unknown tag/);
  assert.throws(() => parseQuery('// name: a :read\n// only a header', 'a.cypher'), /no statement/);
  assert.throws(() => parseQuery('// name: a :read\nMATCH (p) RETURN p; MATCH (q) RETURN q', 'a.cypher'), /one statement/);
});

test('runQuery checks its arguments against the header', () => {
  const store = openStore(':memory:');
  assert.throws(() => runQuery(store, 'exclude', {}), /missing argument fullName/);
  assert.throws(() => runQuery(store, 'exclude', { fullName: 'a/b', nope: 1 }), /unknown argument nope/);
});

test('exclude adds a stub, keeps the repository out of every refresh step, and include lets it back', () => {
  const store = openStore(':memory:');
  upsert(store, select([repo('a/keep'), repo('b/out')]), '2026-11-27');
  assert.equal(toReview(store).length, 2);

  runQuery(store, 'exclude', { fullName: 'b/out', reason: 'not a project' });
  runQuery(store, 'exclude', { fullName: 'c/never-seen', reason: null }); // excluded before it is discovered
  assert.deepEqual([...excludedNames(store)].sort(), ['b/out', 'c/never-seen']);
  assert.deepEqual(runQuery(store, 'excluded').map((r) => [r.fullName, r.reason]), [['b/out', 'not a project'], ['c/never-seen', null]]);

  // the next refresh finds all three; the excluded two are neither listed nor reviewed, and stay excluded
  upsert(store, select([repo('a/keep'), repo('b/out'), repo('c/never-seen')]), '2026-11-28');
  assert.deepEqual(toReview(store).map((i) => i.fullName), ['a/keep']);
  assert.deepEqual(ranked(store, 'stars').map((p) => p.fullName), []); // a/keep is pending its review
  assert.equal(excludedNames(store).size, 2);

  runQuery(store, 'include', { fullName: 'b/out' });
  upsert(store, select([repo('a/keep'), repo('b/out')]), '2026-11-29');
  assert.deepEqual(toReview(store).map((i) => i.fullName), ['a/keep', 'b/out']);
  assert.deepEqual([...excludedNames(store)], ['c/never-seen']);
});

test('find ignores case, as GitHub’s names do', () => {
  const store = openStore(':memory:');
  upsert(store, select([repo('Owner/Repo')]), '2026-11-27');
  assert.equal(runQuery(store, 'find', { fullName: 'owner/repo' })[0]?.fullName, 'Owner/Repo');
  assert.deepEqual(runQuery(store, 'find', { fullName: 'owner/other' }), []);
});

// ---- every query file, run against a fixture store ----

const ok = (fullName: string, themes: string[] = [], summary: string | null = null) => ({ fullName, verdict: 'ok' as const, category: null, reason: null, themes, summary });
const hide = (fullName: string) => ({ fullName, verdict: 'hide' as const, category: 'scam' as const, reason: 'crypto spam', themes: [], summary: null });
const found = (fullName: string): Project => ({ fullName, url: `https://github.com/${fullName}`, description: 'A graph thing', stars: 7, language: 'Rust', pushedAt: '2026-12-01T00:00:00Z', topics: ['graph'] });
const lookup = async (n: string) => found(n);
const verb = (store: Store, verbName: string, name?: string, extra: Partial<Args> = {}) => runVerb(store, { verb: verbName, name, rest: [], ...extra }, { lookup });

/** Shown, model-hidden, shown without a theme, excluded, and added by hand, with the refresh day set. */
async function fixture(): Promise<Store> {
  const store = openStore(':memory:');
  upsert(store, select([repo('a/shown'), repo('a/hid'), repo('a/plain'), repo('b/out')]), '2026-11-27');
  applyVerdicts(store, [ok('a/shown', ['software'], 'Does a thing.'), hide('a/hid'), ok('a/plain', [])], '2026-11-27');
  await verb(store, 'exclude', 'b/out', { reason: 'not a project' });
  await verb(store, 'add', 'c/added');
  return store;
}

const SAMPLES: Record<string, Record<string, string | number | boolean | string[] | null>> = {
  add: { fullName: 'd/new', url: 'https://github.com/d/new', description: '', stars: 1, pushedAt: '2026-12-01T00:00:00Z', key: 'k' },
  'add-themes': { fullName: 'a/plain', themes: ['media'] },
  'apply-verdict': { fullName: 'a/plain', at: '2026-11-28', hidden: false, hiddenBy: null, reason: null, category: null, summary: 'x' },
  'clear-themes': { fullName: 'a/plain' },
  exclude: { fullName: 'a/plain', reason: null },
  excluded: {},
  find: { fullName: 'A/SHOWN' },
  'hidden-by-model': {},
  include: { fullName: 'b/out' },
  'known-projects': {},
  'link-language': { fullName: 'a/plain', language: 'Go' },
  'link-owner': { fullName: 'a/plain', owner: 'a' },
  'link-topics': { fullName: 'a/plain', topics: ['x'] },
  list: {},
  'pin-themes-add': { fullName: 'a/plain', themes: ['media'] },
  'pin-themes-clear': { fullName: 'a/plain' },
  'ranked-activity': { official: false },
  'ranked-stars': { official: false },
  readmes: {},
  'refresh-day': {},
  remove: { fullName: 'c/added' },
  'schema-language': {}, 'schema-owner': {}, 'schema-project': {}, 'schema-theme': {}, 'schema-topic': {},
  'set-description': { fullName: 'c/added', description: 'd' },
  'set-readme': { fullName: 'a/plain', key: null, at: '2026-12-01T00:00:00Z' },
  'set-summary': { fullName: 'a/plain', summary: null },
  show: { fullName: 'a/shown' },
  'theme-counts': {},
  'to-review': {},
  'touch-refresh': { at: '2026-12-02' },
  'unlist-missing': { names: ['a/shown'] },
  unthemed: {},
  'upsert-project': { fullName: 'a/plain', url: 'https://github.com/a/plain', description: 'd', stars: 2, pushedAt: '2026-12-01T00:00:00Z', key: 'k', pending: false, official: false },
  'verdict-state': { fullName: 'a/shown' },
};

test('every query file runs on a fixture store, with a sample here, and a read returns the columns it declares', async () => {
  assert.deepEqual(queryNames(), Object.keys(SAMPLES).sort(), 'a query file and its sample go together');
  const reads: string[] = [];
  for (const n of queryNames()) {
    const store = await fixture();
    const q = loadQuery(n);
    const rows = runQuery(store, n, SAMPLES[n]);
    if (q.mode === 'write') continue;
    reads.push(n);
    assert.ok(rows.length > 0, `${n}: the fixture gives a read something to return`);
    for (const r of rows) assert.deepEqual(Object.keys(r).sort(), q.returns.map((c) => c.name).sort(), `${n}: columns against @returns`);
  }
  assert.ok(reads.length > 10);
});

test('the refresh leaves an added project listed, and the page never shows an excluded one', async () => {
  const store = await fixture();
  upsert(store, select([repo('a/shown'), repo('a/hid'), repo('a/plain'), repo('b/out')]), '2026-11-28');
  const listed = runQuery(store, 'list').filter((r) => r.listed).map((r) => r.fullName);
  assert.ok(listed.includes('c/added') && !listed.includes('b/out'));
  assert.deepEqual(ranked(store, 'stars').map((p) => p.fullName).sort(), ['a/plain', 'a/shown', 'c/added']);
});

test('add reads the repository, keeps the stored spelling, and is idempotent', async () => {
  const store = await fixture();
  await verb(store, 'add', 'C/Added');
  assert.equal(runQuery(store, 'list').filter((r) => String(r.fullName).toLowerCase() === 'c/added').length, 1);
  assert.deepEqual(runQuery(store, 'show', { fullName: 'c/added' })[0].topics, ['graph']);
});

test('set takes the fields a person owns and refuses the refresh’s', async () => {
  const store = await fixture();
  await verb(store, 'set', 'a/shown', { rest: ['summary=Hand-written.', 'themes=media,software'] });
  const shown = runQuery(store, 'show', { fullName: 'a/shown' })[0];
  assert.equal(shown.summary, 'Hand-written.');
  assert.deepEqual((shown.themes as string[]).sort(), ['media', 'software']);
  // pinned themes survive a review
  applyVerdicts(store, [ok('a/shown', ['health'])], '2026-11-29');
  assert.deepEqual((runQuery(store, 'show', { fullName: 'a/shown' })[0].themes as string[]).sort(), ['media', 'software']);

  await verb(store, 'set', 'c/added', { rest: ['description=By hand.'] });
  await assert.rejects(verb(store, 'set', 'a/shown', { rest: ['description=No.'] }), /GitHub's/);
  await assert.rejects(verb(store, 'set', 'a/shown', { rest: ['stars=1'] }), /cannot be set/);
  await assert.rejects(verb(store, 'set', 'a/shown', { rest: ['themes=nonsense'] }), /unknown theme/);
  await assert.rejects(verb(store, 'set', 'a/shown', { rest: ['themes=media,software,health'] }), /at most 2/);
  await assert.rejects(verb(store, 'set', 'z/none', { rest: ['summary=x'] }), UsageError);
});

test('remove deletes an added project and excludes a discovered one', async () => {
  const store = await fixture();
  await verb(store, 'remove', 'c/added');
  assert.deepEqual(runQuery(store, 'find', { fullName: 'c/added' }), []);
  await verb(store, 'remove', 'a/plain');
  assert.ok(excludedNames(store).has('a/plain'));
  assert.deepEqual(runQuery(store, 'find', { fullName: 'a/plain' }).map((r) => r.excluded), [true]);
});

test('list filters by flag and show prints what is set', async () => {
  const store = await fixture();
  assert.deepEqual((await verb(store, 'list', undefined, { only: 'excluded' })), ['b/out  1★  pending  excluded', '1 excluded']);
  assert.ok((await verb(store, 'list')).includes('c/added  7★  curated'));
  assert.ok((await verb(store, 'show', 'a/shown')).includes('themes: software'));
  await assert.rejects(verb(store, 'list', undefined, { only: 'nope' }), UsageError);
  await assert.rejects(verb(store, 'frobnicate'), /unknown verb/);
});
