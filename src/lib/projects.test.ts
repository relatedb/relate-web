import test from 'node:test';
import assert from 'node:assert/strict';
import { DESCRIPTION_MAX, select, selectOfficial, type RawRepo } from './projects.ts';
import { applyVerdicts, fetchedAt, openStore, ranked, toReview, upsert } from './projects-store.ts';
import { parseVerdicts, review, SYSTEM, type Call } from './projects-review.ts';
import { cleanReadme, fetchReadme, fetchReadmes, README_MAX } from './projects-readme.ts';
import { CATEGORIES } from './projects.ts';
import { categorySummary, knownReadmes } from './projects-store.ts';

const repo = (over: Partial<RawRepo> & { full_name: string }): RawRepo => ({
  html_url: `https://github.com/${over.full_name}`,
  description: 'A graph thing',
  stargazers_count: 0,
  language: null,
  pushed_at: '2026-11-01T00:00:00Z',
  fork: false,
  archived: false,
  owner: { login: over.full_name.split('/')[0] },
  ...over,
});

test('select drops forks, archived, private and the project’s own repos, and keeps the undescribed (their README decides)', () => {
  const kept = select([
    repo({ full_name: 'a/keep' }),
    repo({ full_name: 'a/fork', fork: true }),
    repo({ full_name: 'a/old', archived: true }),
    repo({ full_name: 'a/secret', private: true }),
    repo({ full_name: 'a/blank', description: '  ' }),
    repo({ full_name: 'a/none', description: null }),
    repo({ full_name: 'RelateDB/site' }),
  ]);
  assert.deepEqual(kept.map((p) => p.fullName), ['a/keep', 'a/blank', 'a/none']);
  assert.equal(kept[2].description, '');
});

test('select tidies and clips descriptions, lowercases topics and drops duplicates', () => {
  const long = 'x'.repeat(DESCRIPTION_MAX + 50);
  const kept = select([repo({ full_name: 'a/b', description: ' two\n words ', topics: ['Relate', 'graph', 'graph'] }), repo({ full_name: 'A/B' }), repo({ full_name: 'a/long', description: long })]);
  assert.equal(kept.length, 2);
  assert.equal(kept[0].description, 'two words');
  assert.deepEqual(kept[0].topics, ['graph', 'relate']);
  assert.equal(kept[1].description.length, DESCRIPTION_MAX);
  assert.ok(kept[1].description.endsWith('…'));
});

const fixtures = () =>
  select([
    repo({ full_name: 'a/old-big', stargazers_count: 9, pushed_at: '2026-01-01T00:00:00Z', language: 'Rust', topics: ['relate', 'rag'] }),
    repo({ full_name: 'a/new-small', stargazers_count: 1, pushed_at: '2026-11-20T00:00:00Z', language: 'Python' }),
    repo({ full_name: 'b/new-mid', stargazers_count: 4, pushed_at: '2026-11-20T00:00:00Z' }),
  ]);

test('the store ranks by activity and by stars, with stable tie-breaks', () => {
  const store = openStore(':memory:');
  upsert(store, fixtures(), '2026-11-27');
  applyVerdicts(store, fixtures().map((p) => ok(p.fullName)), '2026-11-27');
  assert.deepEqual(ranked(store, 'activity').map((p) => p.fullName), ['b/new-mid', 'a/new-small', 'a/old-big']);
  assert.deepEqual(ranked(store, 'stars').map((p) => p.fullName), ['a/old-big', 'b/new-mid', 'a/new-small']);
  assert.equal(ranked(store, 'stars')[0].language, 'Rust');
  assert.equal(ranked(store, 'stars')[1].language, null);
  assert.equal(fetchedAt(store), '2026-11-27');
});

test('a refresh updates in place, unlists what left, keeps hidden and replaces changed relationships', () => {
  const store = openStore(':memory:');
  upsert(store, fixtures(), '2026-11-27');
  applyVerdicts(store, fixtures().map((p) => ok(p.fullName)), '2026-11-27');
  store.conn.query("MATCH (p:Project {fullName: 'a/new-small'}) SET p.hidden = true");

  const next = fixtures().filter((p) => p.fullName !== 'a/old-big').map((p) => (p.fullName === 'b/new-mid' ? { ...p, stars: 40, language: 'Go' } : p));
  upsert(store, next, '2026-12-04');
  applyVerdicts(store, next.map((p) => ok(p.fullName)), '2026-12-04');

  assert.deepEqual(ranked(store, 'stars').map((p) => [p.fullName, p.stars, p.language]), [['b/new-mid', 40, 'Go']]);
  const count = (q: string) => Number(store.conn.query(q).rows[0].n);
  assert.equal(count("MATCH (p:Project {fullName: 'a/old-big'}) RETURN count(p) AS n"), 1); // unlisted, not deleted
  assert.equal(count("MATCH (:Project {fullName: 'b/new-mid'})-[r:WRITTEN_IN]->() RETURN count(r) AS n"), 1); // the old language edge is gone
  assert.equal(fetchedAt(store), '2026-12-04');
});

const names = (store: ReturnType<typeof openStore>) => ranked(store, 'stars').map((p) => p.fullName).sort();
const ok = (fullName: string, category: string | null = null, summary: string | null = null, kind: 'app' | 'tool' | 'integration' = 'app', features: string[] = []) => ({ fullName, verdict: 'ok' as const, hiddenAs: null, reason: null, category, kind, features, summary });
const hide = (fullName: string) => ({ fullName, verdict: 'hide' as const, hiddenAs: 'scam' as const, reason: 'crypto spam', category: null, kind: null, features: [] as string[], summary: null });

test('parseVerdicts keeps well-formed answers for the batch and drops the rest', () => {
  const batch = [{ fullName: 'a/x', description: 'd', topics: [], readme: '' }, { fullName: 'a/y', description: 'd', topics: [], readme: '' }];
  const reply = 'Here you go:\n[{"fullName":"a/x","verdict":"hide","hiddenAs":"scam","reason":"  crypto\\n spam "},{"fullName":"a/y","verdict":"maybe"},{"fullName":"z/other","verdict":"ok"},{"fullName":"a/x","verdict":"ok"}]';
  assert.deepEqual(parseVerdicts(reply, batch), [{ fullName: 'a/x', verdict: 'hide', hiddenAs: 'scam', reason: 'crypto spam', category: null, kind: null, features: [], summary: null }]);
  assert.deepEqual(parseVerdicts('no json', batch), []);
  assert.deepEqual(parseVerdicts('[{"fullName":"a/y","verdict":"hide","hiddenAs":"nonsense"}]', batch)[0].hiddenAs, 'other');
});

test('review batches, reports failures and leaves unanswered projects unreviewed', async () => {
  const items = Array.from({ length: 45 }, (_, i) => ({ fullName: `a/p${i}`, description: 'd', topics: [], readme: '' }));
  let calls = 0;
  const call: Call = async (_system, user) => {
    calls++;
    if (calls === 2) throw new Error('boom');
    const batch = JSON.parse(user) as { fullName: string }[];
    return JSON.stringify(batch.slice(0, -1).map((b) => ({ fullName: b.fullName, verdict: 'ok' })));
  };
  const r = await review(items, call);
  assert.equal(calls, 3);
  assert.equal(r.errors.length, 1);
  assert.equal(r.verdicts.length, 19 + 4);
  assert.equal(r.unreviewed.length, 45 - 23);
});

test('a new project is pending until reviewed; a backfilled one stays visible; changed text goes pending again', () => {
  const store = openStore(':memory:');
  upsert(store, fixtures(), '2026-11-27');
  assert.deepEqual(names(store), []); // all new: pending
  assert.equal(toReview(store).length, 3);

  applyVerdicts(store, [ok('a/old-big'), ok('a/new-small'), hide('b/new-mid')], '2026-11-27');
  assert.deepEqual(names(store), ['a/new-small', 'a/old-big']); // the hidden one is out
  assert.equal(toReview(store).length, 0);

  const changed = fixtures().map((p) => (p.fullName === 'a/old-big' ? { ...p, description: 'now something else' } : p));
  upsert(store, changed, '2026-11-28');
  assert.deepEqual(names(store), ['a/new-small']); // changed text: pending
  assert.deepEqual(toReview(store).map((i) => i.fullName), ['a/old-big']);

  // a store from before the review existed: listed, unreviewed, not pending
  const legacy = openStore(':memory:');
  upsert(legacy, fixtures(), '2026-11-27');
  legacy.conn.query('MATCH (p:Project) SET p.pending = false REMOVE p.reviewedKey');
  upsert(legacy, fixtures(), '2026-11-28');
  assert.equal(names(legacy).length, 3);
  assert.equal(toReview(legacy).length, 3);
});

test('the model hides and re-shows only what it hid; a person’s hide and override win', () => {
  const store = openStore(':memory:');
  upsert(store, fixtures(), '2026-11-27');
  applyVerdicts(store, [hide('a/old-big'), ok('a/new-small'), ok('b/new-mid')], '2026-11-27');
  assert.ok(!names(store).includes('a/old-big'));

  // an edit gets it re-reviewed; this time it is fine, and the model un-hides what it hid
  upsert(store, fixtures().map((p) => (p.fullName === 'a/old-big' ? { ...p, description: 'edited' } : p)), '2026-11-28');
  applyVerdicts(store, [ok('a/old-big')], '2026-11-28');
  assert.ok(names(store).includes('a/old-big'));

  // a person hides one: a later ok from the model does not show it
  store.conn.query("MATCH (p:Project {fullName: 'a/new-small'}) SET p.hidden = true");
  upsert(store, fixtures().map((p) => (p.fullName === 'a/new-small' ? { ...p, description: 'edited' } : p)), '2026-11-29');
  applyVerdicts(store, [ok('a/new-small')], '2026-11-29');
  assert.ok(!names(store).includes('a/new-small'));

  // a person shows one with override: a later hide from the model does not hide it
  store.conn.query("MATCH (p:Project {fullName: 'b/new-mid'}) SET p.hidden = false, p.override = true");
  upsert(store, fixtures().map((p) => (p.fullName === 'b/new-mid' ? { ...p, description: 'edited' } : p)), '2026-11-30');
  applyVerdicts(store, [hide('b/new-mid')], '2026-11-30');
  assert.ok(names(store).includes('b/new-mid'));
});

test('selectOfficial keeps the project’s public, live, own repositories, described or not', () => {
  const own = (name: string, over: Partial<RawRepo> = {}) => repo({ full_name: `relatedb/${name}`, ...over });
  const kept = selectOfficial([
    own('relate', { stargazers_count: 500 }),
    own('tap', { description: null }),
    own('forked', { fork: true }),
    own('old', { archived: true }),
    own('hidden', { private: true }),
    repo({ full_name: 'elsewhere/thing' }),
  ]);
  assert.deepEqual(kept.map((p) => p.fullName), ['relatedb/relate', 'relatedb/tap']);
  assert.equal(kept[1].description, '');
  assert.ok(kept.every((p) => p.official));
});

test('official repositories are ranked apart, never pending, and left out of the review', () => {
  const store = openStore(':memory:');
  const own = selectOfficial([repo({ full_name: 'relatedb/relate', stargazers_count: 500 }), repo({ full_name: 'relatedb/web', stargazers_count: 2 })]);
  upsert(store, [...fixtures(), ...own], '2026-11-27');
  assert.deepEqual(toReview(store).map((i) => i.fullName).sort(), ['a/new-small', 'a/old-big', 'b/new-mid']);
  applyVerdicts(store, fixtures().map((p) => ok(p.fullName)), '2026-11-27');
  assert.deepEqual(ranked(store, 'stars', 'official').map((p) => p.fullName), ['relatedb/relate', 'relatedb/web']);
  assert.ok(!ranked(store, 'stars').some((p) => p.fullName.startsWith('relatedb/')));
  assert.ok(!ranked(store, 'activity').some((p) => p.fullName.startsWith('relatedb/')));
});

test('parseVerdicts keeps one known category, a known kind (app when unsure), tidy features, and none of them for a hidden project', () => {
  const batch = ['x', 'y', 'z', 'w'].map((n) => ({ fullName: `a/${n}`, description: 'd', topics: [], readme: '' }));
  const reply = JSON.stringify([
    { fullName: 'a/x', verdict: 'ok', category: 'legal', kind: 'tool', features: ['MCP Server', 'mcp-server', 'CLI', 7, 'a', 'b', 'c', 'd', 'e'] },
    { fullName: 'a/y', verdict: 'hide', hiddenAs: 'scam', reason: 'spam', category: 'legal', kind: 'tool', features: ['cli'] },
    { fullName: 'a/z', verdict: 'ok', category: ['legal', 'health'], kind: 'nonsense' },
    { fullName: 'a/w', verdict: 'ok', category: 'nonsense' },
  ]);
  const got = parseVerdicts(reply, batch);
  assert.deepEqual(got.map((v) => v.category), ['legal', null, null, null]);
  assert.deepEqual(got.map((v) => v.kind), ['tool', null, 'app', 'app']);
  assert.deepEqual(got[0].features, ['mcp-server', 'cli', 'a', 'b', 'c', 'd']);
  assert.deepEqual(got[1].features, []);
});

test('a category is one word, in a short list, with a hint, and its id is its lower-cased label', () => {
  assert.equal(new Set(CATEGORIES.map((c) => c.id)).size, CATEGORIES.length);
  for (const c of CATEGORIES) {
    assert.match(c.label, /^[A-Z][a-z]+$/, c.label);
    assert.equal(c.id, c.label.toLowerCase());
    assert.ok(c.hint.length > 20);
  }
});

test('a category is stored per project, replaced on review, kept under categoryOverride, and ranked() returns it', () => {
  const store = openStore(':memory:');
  upsert(store, fixtures(), '2026-11-27');
  applyVerdicts(store, [ok('a/old-big', 'legal'), ok('a/new-small'), ok('b/new-mid', 'entertainment')], '2026-11-27');
  const category = () => Object.fromEntries(ranked(store, 'stars').map((p) => [p.fullName, p.category]));
  assert.deepEqual(category(), { 'a/old-big': 'legal', 'b/new-mid': 'entertainment', 'a/new-small': undefined });
  assert.equal(toReview(store).length, 0); // none still counts as labelled

  applyVerdicts(store, [ok('a/old-big', 'business')], '2026-11-28'); // replaced, not added to
  assert.equal(category()['a/old-big'], 'business');

  store.conn.query("MATCH (p:Project {fullName: 'b/new-mid'}) SET p.categoryOverride = true");
  applyVerdicts(store, [ok('b/new-mid', 'security')], '2026-11-28');
  assert.equal(category()['b/new-mid'], 'entertainment'); // a person's category wins

  // a person's pin on a project with none keeps it out of every later review
  store.conn.query("MATCH (p:Project {fullName: 'a/new-small'}) REMOVE p.categorised SET p.categoryOverride = true");
  assert.equal(toReview(store).length, 0);
  store.conn.query("MATCH (p:Project {fullName: 'a/new-small'}) REMOVE p.categoryOverride");

  // a project never categorised is looked at again, once
  store.conn.query("MATCH (p:Project {fullName: 'a/new-small'}) REMOVE p.categorised");
  assert.deepEqual(toReview(store).map((i) => i.fullName), ['a/new-small']);
});

test('the review sets kind and features for a discovered project, and leaves a curated or pinned kind alone', () => {
  const store = openStore(':memory:');
  upsert(store, fixtures(), '2026-11-27');
  const kinds = () => Object.fromEntries(ranked(store, 'stars').map((p) => [p.fullName, [p.kind, p.features]]));
  applyVerdicts(store, [ok('a/old-big', 'developer', null, 'tool', ['cli']), ok('b/new-mid', 'developer', null, 'tool', ['mcp-server'])], '2026-11-27');
  assert.deepEqual(kinds()['a/old-big'], ['tool', ['cli']]);
  store.conn.query("MATCH (p:Project {fullName: 'b/new-mid'}) SET p.kind = 'app', p.kindOverride = true");
  applyVerdicts(store, [ok('b/new-mid', 'developer', null, 'integration', ['x'])], '2026-11-28');
  assert.equal(kinds()['b/new-mid'][0], 'app'); // a person's kind wins
  store.conn.query("MATCH (p:Project {fullName: 'a/old-big'}) SET p.source = 'curated'");
  applyVerdicts(store, [ok('a/old-big', 'developer', null, 'app', [])], '2026-11-29');
  assert.equal(kinds()['a/old-big'][0], 'tool'); // a curated project's kind is a person's
});

test('cleanReadme keeps what says what a project is for and drops the markup around it', () => {
  const raw = '# Tripwire\n\n[![CI](https://x/ci.svg)](https://x/ci) ![logo](a.png)\n<p align="center"><img src="b.png"></p>\n<!-- hidden -->\n**A [circuit-breaker](https://x) for AI agents.**\n\n```sh\nnpm i tripwire\n```\n---\nSee https://example.com for more.';
  assert.equal(cleanReadme(raw), 'Tripwire A circuit-breaker for AI agents. See for more.');
  assert.equal(cleanReadme('[![a](b)](c)\n![d](e)\n<br>'), '');
  const long = cleanReadme('word '.repeat(2000));
  assert.ok(long.length <= README_MAX && !long.endsWith(' '));
});

test('fetchReadme maps the API to an excerpt, none or an error, and never throws', async () => {
  const reply = (status: number, body = '') => async () => ({ ok: status >= 200 && status < 300, status, text: async () => body });
  const ok = await fetchReadme('a/x', {}, reply(200, '# Title\nWhat it does.'));
  assert.equal(ok.status, 'ok');
  assert.equal(ok.status === 'ok' && ok.excerpt, 'Title What it does.');
  assert.equal((await fetchReadme('a/x', {}, reply(404))).status, 'none');
  assert.equal((await fetchReadme('a/x', {}, reply(200, '![b](c)'))).status, 'none');
  assert.equal((await fetchReadme('a/x', {}, reply(403))).status, 'error');
  assert.equal((await fetchReadme('a/x', {}, async () => { throw new Error('offline'); })).status, 'error');
  const many = await fetchReadmes(['a/1', 'a/2', 'a/3'], {}, reply(200, 'text'), 2);
  assert.deepEqual([...many.keys()].sort(), ['a/1', 'a/2', 'a/3']);
});

test('the review prompt files by purpose and asks for a summary; summaries and categories are validated', () => {
  assert.ok(SYSTEM.includes('Never file it by how it is built'));
  for (const c of CATEGORIES) assert.ok(SYSTEM.includes(`"${c.id}"`));
  assert.ok(SYSTEM.includes('An MCP server is a feature'));
  const batch = [{ fullName: 'a/x', description: '', topics: [], readme: 'r' }];
  const got = parseVerdicts(JSON.stringify([{ fullName: 'a/x', verdict: 'ok', category: 'legal', summary: '  Checks   what a lot allows.\n' }]), batch);
  assert.equal(got[0].summary, 'Checks what a lot allows.');
  assert.equal(parseVerdicts(JSON.stringify([{ fullName: 'a/x', verdict: 'ok', summary: 7 }]), batch)[0].summary, null);
});

test('a README change gets a project reviewed again but never makes it pending; the summary is kept', () => {
  const store = openStore(':memory:');
  upsert(store, fixtures(), '2026-11-27');
  applyVerdicts(store, fixtures().map((p) => ok(p.fullName, null, `${p.fullName} does things`)), '2026-11-27');
  assert.equal(toReview(store).length, 0);
  assert.equal(ranked(store, 'stars')[0].summary, 'a/old-big does things');

  const withReadme = fixtures().map((p) => (p.fullName === 'a/old-big' ? { ...p, readme: { key: 'k1', pushedAt: p.pushedAt } } : p));
  upsert(store, withReadme, '2026-11-28');
  assert.ok(names(store).includes('a/old-big')); // still shown while its new review is due
  assert.deepEqual(toReview(store).map((i) => i.fullName), ['a/old-big']);
  assert.equal(toReview(store)[0].readme, ''); // the refresh script attaches the excerpt
  assert.deepEqual(knownReadmes(store).get('a/old-big'), { pushedAt: '2026-01-01T00:00:00Z', key: 'k1' });

  applyVerdicts(store, [ok('a/old-big')], '2026-11-28');
  assert.equal(toReview(store).length, 0);
  // a refresh that did not read the README leaves what the store has
  upsert(store, fixtures(), '2026-11-29');
  assert.equal(knownReadmes(store).get('a/old-big')?.key, 'k1');
  assert.equal(toReview(store).length, 0);
});

test('categorySummary counts shown projects per category, with a spread sample and those with none last', () => {
  const store = openStore(':memory:');
  const many = Array.from({ length: 10 }, (_, i) => repo({ full_name: `a/p${String(i).padStart(2, '0')}`, pushed_at: `2026-11-${10 + i}T00:00:00Z` }));
  upsert(store, select([...many, repo({ full_name: 'b/none' }), repo({ full_name: 'b/hidden' }), repo({ full_name: 'b/pending' })]), '2026-11-27');
  applyVerdicts(store, [...many.map((r, i) => ok(r.full_name, i < 7 ? 'developer' : 'entertainment')), ok('b/none'), ok('b/hidden', 'entertainment')], '2026-11-27');
  store.conn.query("MATCH (p:Project {fullName: 'b/hidden'}) SET p.hidden = true");
  const got = categorySummary(store, 3);
  assert.deepEqual(got.map((t) => [t.id, t.count]), [['developer', 7], ['entertainment', 3], [null, 1]]); // hidden and pending ones are not counted
  assert.deepEqual(got[0].sample, ['a/p00', 'a/p02', 'a/p04']);
  assert.deepEqual(got[2].sample, ['b/none']);
});

test('cleanHomepage: a web address to link to; a bare domain gets https; the rest, and GitHub itself, is none', async () => {
  const { cleanHomepage } = await import('./projects.ts');
  assert.equal(cleanHomepage('https://example.com/app'), 'https://example.com/app');
  assert.equal(cleanHomepage('example.com'), 'https://example.com/');
  for (const none of [null, undefined, '', '  ', 'not a url', 'ftp://example.com', 'localhost', 'https://github.com/o/r', 'javascript:alert(1)']) assert.equal(cleanHomepage(none), null, String(none));
});

test('the model never hides an entry in an event', () => {
  const store = openStore(':memory:');
  upsert(store, fixtures(), '2026-11-27');
  store.conn.query("MATCH (p:Project {fullName: 'a/old-big'}) MERGE (e:Event {id: 'hackathon-26'}) MERGE (p)-[:PARTICIPATED_IN {url: 'u'}]->(e)");
  applyVerdicts(store, [hide('a/old-big'), hide('b/new-mid')], '2026-11-28');
  const shown = ranked(store, 'stars').map((p) => p.fullName);
  assert.ok(shown.includes('a/old-big')); // an entry stays
  assert.ok(!shown.includes('b/new-mid')); // anything else is hidden
});

test('a project reviewed under an earlier revision of the categories is reviewed again, and its pin stays', () => {
  const store = openStore(':memory:');
  upsert(store, fixtures(), '2026-11-27');
  applyVerdicts(store, [ok('a/old-big', 'legal')], '2026-11-27');
  assert.equal(toReview(store).some((i) => i.fullName === 'a/old-big'), false);
  store.conn.query("MATCH (p:Project {fullName: 'a/old-big'}) SET p.categoryRev = 0");
  assert.equal(toReview(store).some((i) => i.fullName === 'a/old-big'), true);
});

test('a category page: members by stars and activity, rails with each project once, the list without them', async () => {
  const { categoryMembers, categorySections, categoryList, categoryHero } = await import('./projects-page.ts');
  const { CATEGORIES, COLLECTIONS } = await import('./projects.ts');
  assert.equal(new Set([...CATEGORIES.map((c) => c.id), ...COLLECTIONS.map((c) => c.id)]).size, CATEGORIES.length + COLLECTIONS.length); // one route, no shared id
  const store = openStore(':memory:');
  const many = Array.from({ length: 12 }, (_, i) => repo({ full_name: `a/p${String(i).padStart(2, '0')}`, stargazers_count: i === 3 ? 0 : 20 - i, pushed_at: `2026-11-${10 + i}T00:00:00Z` }));
  upsert(store, select(many), '2026-11-27');
  applyVerdicts(store, many.map((r) => ok(r.full_name, 'legal')), '2026-11-27');
  store.conn.query("MATCH (p:Project {fullName: 'a/p07'}) SET p.featured = true");
  const m = categoryMembers(store, 'legal');
  assert.equal(m.byStars.length, 12);
  assert.equal(m.byStars[0].fullName, 'a/p00');
  assert.equal(m.byActivity[0].fullName, 'a/p11');
  const { sections, shown } = categorySections(m);
  assert.deepEqual(sections.map((s) => s.id), ['featured', 'active', 'starred']);
  assert.deepEqual(sections[0].groups[0].cards.map((c) => c.id), ['a/p07']);
  const drawn = sections.flatMap((s) => s.groups[0].cards.map((c) => c.id));
  assert.equal(new Set(drawn).size, drawn.length); // each once
  assert.equal(shown.size, drawn.length);
  const list = categoryList(m, shown)[0].items.map((i) => i.p.fullName);
  assert.equal(list.length, 12 - drawn.length);
  assert.ok(!list.some((n) => shown.has(n)));
  assert.deepEqual(categoryHero(CATEGORIES.find((c) => c.id === 'legal')!, 12).stats, [{ value: '12', label: 'projects' }]);
});
