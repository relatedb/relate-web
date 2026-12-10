import test from 'node:test';
import assert from 'node:assert/strict';
import { loadQuery, parseQuery, queryNames, runQuery } from './projects-queries.ts';
import { excludedNames, openStore, ranked, toReview, upsert } from './projects-store.ts';
import { select, type RawRepo } from './projects.ts';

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
