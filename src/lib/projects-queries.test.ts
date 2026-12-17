import test from 'node:test';
import { badgeJson, badgePath, badgeSvg, badgeText } from './badges.ts';
import { flagClaims, scanBadges } from './projects-badges.ts';
import { fetchReadme } from './projects-readme.ts';
import assert from 'node:assert/strict';
import { loadQuery, parseQuery, queryNames, runQuery } from './projects-queries.ts';
import { applyVerdicts, badgeFlags, curatedNames, excludedNames, heldBadges, openStore, ranked, recordBadgeClaims, refreshCurated, toReview, upsert, type Store } from './projects-store.ts';
import { runVerb, UsageError, type Args } from './projects-verbs.ts';
import { eventSections, heroSections, landingHero, winnersOf } from './projects-page.ts';
import { AWARDS, CATEGORIES, THEMES, select, type Project, type RawRepo } from './projects.ts';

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
const lookup = async (n: string) => ({ ...found(n), pushedAt: n === 'relatedb/framework' ? '2026-12-08T00:00:00Z' : '2026-12-01T00:00:00Z' });
const verb = (store: Store, verbName: string, name?: string, extra: Partial<Args> = {}) => runVerb(store, { verb: verbName, name, rest: [], ...extra }, { lookup });

/** Shown, model-hidden, shown without a theme, excluded, and added by hand, with the refresh day set. */
async function fixture(): Promise<Store> {
  const store = openStore(':memory:');
  upsert(store, select([repo('a/shown'), repo('a/hid'), repo('a/plain'), repo('b/out')]), '2026-11-27');
  applyVerdicts(store, [ok('a/shown', ['software'], 'Does a thing.'), hide('a/hid'), ok('a/plain', [])], '2026-11-27');
  await verb(store, 'exclude', 'b/out', { reason: 'not a project' });
  await verb(store, 'add', 'c/added', { kind: 'integration', note: 'Ships a driver.', docs: 'https://example.com/docs' });
  await verb(store, 'add', 'u/framework', { kind: 'integration', fork: 'relatedb/framework' }); // a pair
  await verb(store, 'award', 'a/shown', { rest: ['hackathon-26-first'] });
  runQuery(store, 'set-badge-claims', { fullName: 'a/shown', claims: ['hackathon-26-first|a/shown'] }); // a held badge, embedded in its own README
  return store;
}

const SAMPLES: Record<string, Record<string, string | number | boolean | string[] | null>> = {
  add: { fullName: 'd/new', url: 'https://github.com/d/new', description: '', stars: 1, pushedAt: '2026-12-01T00:00:00Z', key: 'k', kind: 'tool', note: null, docsUrl: null },
  'add-themes': { fullName: 'a/plain', themes: ['media'] },
  award: { fullName: 'a/shown', award: 'hackathon-26-second', event: 'hackathon-26', title: 'Second place', rank: 2 },
  awards: {},
  'badge-claims': {},
  'set-badge-claims': { fullName: 'a/plain', claims: ['hackathon-26-first|a/plain'] },
  'apply-verdict': { fullName: 'a/plain', at: '2026-11-28', hidden: false, hiddenBy: null, reason: null, category: null, summary: 'x' },
  'clear-themes': { fullName: 'a/plain' },
  'curated-names': {},
  exclude: { fullName: 'a/plain', reason: null },
  excluded: {},
  find: { fullName: 'A/SHOWN' },
  'hidden-by-model': {},
  include: { fullName: 'b/out' },
  'known-projects': {},
  'link-language': { fullName: 'a/plain', language: 'Go' },
  'link-owner': { fullName: 'a/plain', owner: 'a' },
  'link-topics': { fullName: 'a/plain', topics: ['x'] },
  'link-fork': { fullName: 'c/added', fork: 'a/plain' },
  list: {},
  'pin-themes-add': { fullName: 'a/plain', themes: ['media'] },
  'pin-themes-clear': { fullName: 'a/plain' },
  'ranked-activity': { official: false },
  'ranked-stars': { official: false },
  readmes: {},
  'refresh-curated': { fullName: 'c/added', stars: 9, pushedAt: '2026-12-05T00:00:00Z' },
  'refresh-day': {},
  remove: { fullName: 'c/added' },
  'remove-fork': { fullName: 'u/framework' },
  'schema-award': {}, 'schema-language': {}, 'schema-owner': {}, 'schema-project': {}, 'schema-theme': {}, 'schema-topic': {},
  'set-description': { fullName: 'c/added', description: 'd' },
  'set-devpost': { fullName: 'a/plain', devpostUrl: 'https://relate.devpost.com/submissions/1-x', videoUrl: null, links: [] },
  'set-docs': { fullName: 'c/added', docsUrl: null },
  'set-kind': { fullName: 'a/plain', kind: 'tool' },
  'set-note': { fullName: 'c/added', note: null },
  'set-publications': { fullName: 'a/plain', publications: ['https://example.com/post'] },
  'set-readme': { fullName: 'a/plain', key: null, at: '2026-12-01T00:00:00Z' },
  'set-summary': { fullName: 'a/plain', summary: null },
  show: { fullName: 'a/shown' },
  'theme-counts': {},
  'to-review': {},
  'touch-refresh': { at: '2026-12-02' },
  unaward: { fullName: 'a/shown', award: 'hackathon-26-first' },
  'unlist-missing': { names: ['a/shown'] },
  unthemed: {},
  'upsert-project': { fullName: 'a/plain', url: 'https://github.com/a/plain', description: 'd', stars: 2, pushedAt: '2026-12-01T00:00:00Z', key: 'k', pending: false, source: 'discovered' },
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
  assert.deepEqual(ranked(store, 'stars').map((p) => p.fullName).sort(), ['a/plain', 'a/shown', 'c/added', 'u/framework']); // the pair's fork is not listed apart
});

test('add reads the repository, keeps the stored spelling, and is idempotent', async () => {
  const store = await fixture();
  await verb(store, 'add', 'C/Added', { kind: 'integration' });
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
  assert.ok((await verb(store, 'list')).includes('c/added  7★  curated  integration'));
  assert.ok((await verb(store, 'show', 'a/shown')).includes('themes: software'));
  await assert.rejects(verb(store, 'list', undefined, { only: 'nope' }), UsageError);
  await assert.rejects(verb(store, 'frobnicate'), /unknown verb/);
});

test('add needs a kind, and a curated project carries its kind, note and docs link', async () => {
  const store = await fixture();
  await assert.rejects(verb(store, 'add', 'd/new'), /needs --kind/);
  await assert.rejects(verb(store, 'add', 'd/new', { kind: 'gadget' }), /needs --kind/);
  const c = ranked(store, 'stars').find((p) => p.fullName === 'c/added');
  assert.deepEqual([c?.source, c?.kind, c?.note, c?.docsUrl, c?.fork], ['curated', 'integration', 'Ships a driver.', 'https://example.com/docs', null]);
  assert.equal(ranked(store, 'stars').find((p) => p.fullName === 'a/shown')?.kind, 'app'); // a discovered project is an app
  await verb(store, 'set', 'c/added', { rest: ['kind=tool', 'note=Reads graphs.', 'docs='] });
  const after = ranked(store, 'stars').find((p) => p.fullName === 'c/added');
  assert.deepEqual([after?.kind, after?.note, after?.docsUrl], ['tool', 'Reads graphs.', null]);
  await assert.rejects(verb(store, 'set', 'a/shown', { rest: ['note=x'] }), /not added on purpose/);
  await assert.rejects(verb(store, 'set', 'c/added', { rest: ['kind=gadget'] }), /kind is one of/);
});

test('a pair is one entry: the upstream’s identity, the fork’s last push, and both go together', async () => {
  const store = await fixture();
  const pair = ranked(store, 'activity').filter((p) => p.fullName === 'u/framework' || p.fullName === 'relatedb/framework');
  assert.equal(pair.length, 1);
  assert.deepEqual([pair[0].fullName, pair[0].pushedAt, pair[0].fork?.fullName], ['u/framework', '2026-12-08T00:00:00Z', 'relatedb/framework']);
  await verb(store, 'remove', 'u/framework');
  assert.deepEqual(runQuery(store, 'list').map((r) => r.fullName).filter((n) => String(n).endsWith('/framework')), []); // the fork goes with it
});

test('a curated project survives a refresh that does not return it, and the curated record wins when the search finds it', async () => {
  const store = await fixture();
  runQuery(store, 'set-description', { fullName: 'c/added', description: 'By hand.' });
  upsert(store, select([repo('a/shown'), repo('c/added'), repo('a/plain')]), '2026-11-28'); // the search finds c/added, not u/framework
  const by = new Map(runQuery(store, 'list').map((r) => [r.fullName, r]));
  assert.equal(by.get('u/framework')?.listed, true);
  assert.equal(by.get('relatedb/framework')?.listed, true);
  assert.deepEqual([by.get('c/added')?.source, by.get('c/added')?.pending], ['curated', false]);
  assert.equal(runQuery(store, 'show', { fullName: 'c/added' })[0].description, 'By hand.');
  assert.equal(toReview(store).some((i) => i.fullName === 'c/added'), true); // still read for themes and a summary
});

test('refreshCurated updates stars, last push and edges from GitHub and leaves a person’s words alone', async () => {
  const store = await fixture();
  refreshCurated(store, [{ ...found('c/added'), stars: 99, pushedAt: '2026-12-09T00:00:00Z', language: 'Go', topics: ['x'] }]);
  const c = runQuery(store, 'show', { fullName: 'c/added' })[0];
  assert.deepEqual([c.stars, c.pushedAt, c.language, c.topics, c.note], [99, '2026-12-09T00:00:00Z', 'Go', ['x'], 'Ships a driver.']);
  assert.deepEqual(curatedNames(store), ['c/added', 'relatedb/framework', 'u/framework']);
});

test('award gives a project a place or a named award, checks the id, and holds a place once', async () => {
  const store = await fixture();
  assert.deepEqual(ranked(store, 'stars').find((p) => p.fullName === 'a/shown')?.awards, ['hackathon-26-first']);
  await verb(store, 'award', 'a/shown', { rest: ['hackathon-26-first'] }); // repeating changes nothing
  assert.equal(runQuery(store, 'awards').length, 1);
  await assert.rejects(verb(store, 'award', 'a/plain', { rest: ['hackathon-26-first'] }), /held by a\/shown/);
  await assert.rejects(verb(store, 'award', 'a/plain', { rest: ['hackathon-26-nonsense'] }), /the award is one of/);
  await verb(store, 'award', 'a/plain', { rest: ['hackathon-26-second'] });
  assert.deepEqual((await verb(store, 'awards')), ['hackathon-26-first  a/shown', 'hackathon-26-second  a/plain']);
  await verb(store, 'unaward', 'a/shown', { rest: ['hackathon-26-first'] });
  await verb(store, 'award', 'a/plain', { rest: ['hackathon-26-first'] }); // the place is free again
});

test('award warns when the project is not shown, and a refresh leaves awards alone', async () => {
  const store = await fixture();
  const lines = await verb(store, 'award', 'a/hid', { rest: ['hackathon-26-third'] });
  assert.match(lines[1], /^warning: a\/hid is not shown/);
  upsert(store, select([repo('a/shown')]), '2026-11-28'); // a/shown stays, the others leave the search
  assert.equal(runQuery(store, 'awards').length, 2);
  assert.deepEqual(ranked(store, 'stars').find((p) => p.fullName === 'a/shown')?.awards, ['hackathon-26-first']);
});

test('ranked takes a topic scope, matching any of the topics case-insensitively', async () => {
  const store = openStore(':memory:');
  const tagged = (n: string, topics: string[]) => ({ ...repo(n), topics });
  upsert(store, select([tagged('a/x', ['relate', 'relate-neo4j-hackathon']), tagged('a/y', ['relate', 'Hackathon']), tagged('a/z', ['relate'])]), '2026-11-27');
  applyVerdicts(store, ['a/x', 'a/y', 'a/z'].map((n) => ok(n)), '2026-11-27');
  const names = (t?: string[]) => ranked(store, 'stars', 'community', t).map((p) => p.fullName).sort();
  assert.deepEqual(names(), ['a/x', 'a/y', 'a/z']);
  assert.deepEqual(names(['relate-neo4j-hackathon', 'relate-hackathon', 'hackathon']), ['a/x', 'a/y']);
  assert.deepEqual(names(['nothing']), []);
});

test('ranked takes a creation window that also admits a project without a topic, by UTC day, ends included', async () => {
  const store = openStore(':memory:');
  const made = (n: string, created_at?: string, topics = ['relate']) => ({ ...repo(n), topics, created_at });
  upsert(store, select([
    made('a/tagged', '2026-09-01T00:00:00Z', ['relate', 'hackathon']),
    made('a/first-day', '2026-11-11T00:00:00Z'),
    made('a/last-day', '2026-12-12T23:59:59Z'),
    made('a/before', '2026-11-10T23:59:59Z'),
    made('a/after', '2026-12-13T00:00:00Z'),
    made('a/unknown'),
  ]), '2026-12-10');
  applyVerdicts(store, ['a/tagged', 'a/first-day', 'a/last-day', 'a/before', 'a/after', 'a/unknown'].map((n) => ok(n)), '2026-12-10');
  const window = { from: '2026-11-11', to: '2026-12-12' };
  const names = (w?: typeof window) => ranked(store, 'stars', 'community', ['hackathon'], w).map((p) => p.fullName).sort();
  assert.deepEqual(names(), ['a/tagged']);
  assert.deepEqual(names(window), ['a/first-day', 'a/last-day', 'a/tagged']);
});

test('winnersOf places a project by its best award, once, whatever its topics', async () => {
  const store = await fixture(); // a/shown holds first place; neither project carries an event topic
  await verb(store, 'award', 'a/shown', { rest: ['hackathon-26-third'] });
  await verb(store, 'award', 'a/plain', { rest: ['hackathon-26-second'] });
  const w = winnersOf(ranked(store, 'stars'), 'hackathon-26');
  assert.deepEqual(w.map((x) => [x.p.fullName, x.held.map((d) => d.rank)]), [['a/shown', [1, 3]], ['a/plain', [2]]]);
  assert.deepEqual(winnersOf(ranked(store, 'stars'), 'another-event'), []);
});

test('heroSections: the places, then each named award, the honorable mentions under their headings, each project once', async () => {
  const store = await fixture(); // a/shown holds first place: take it away so it joins the honorable mentions
  await verb(store, 'unaward', 'a/shown', { rest: ['hackathon-26-first'] });
  await verb(store, 'award', 'a/shown', { rest: ['hackathon-26-honorable-memory'] });
  await verb(store, 'award', 'a/plain', { rest: ['hackathon-26-community-choice'] });
  const sections = heroSections(winnersOf(ranked(store, 'stars'), 'hackathon-26'), 'hackathon-26');
  assert.deepEqual(sections.map((s) => [s.title, s.groups.map((g) => [g.label, g.items.map((i) => i.p.fullName)])]), [
    ['Community choice', [[undefined, ['a/plain']]]],
    ['Honorable mentions', [['Agent memory', ['a/shown']]]],
  ]);
});

test('eventSections: the places are the podium, a few of one award a rail, many a grid; landingHero counts and never types', async () => {
  const store = await fixture();
  await verb(store, 'award', 'a/plain', { rest: ['hackathon-26-community-choice'] });
  const sections = heroSections(winnersOf(ranked(store, 'stars'), 'hackathon-26'), 'hackathon-26');
  const landing = eventSections(sections, 'hackathon-26', 'Relate Hackathon 2026');
  assert.deepEqual(landing.map((s) => [s.id, s.layout]), [['winners', 'podium'], ['community-choice', 'rail']]);
  const first = landing[0].groups[0].cards[0];
  assert.equal(first.tone, 'brand');
  assert.match(first.badge!.src, /\.compact\.svg$/);
  assert.deepEqual(landing[1].groups[0].cards.map((c) => c.tone), ['success']);
  const category = { id: 'e', label: 'E', description: 'd', topics: [], event: 'hackathon-26', listed: false };
  assert.equal(landingHero(category, { awards: 0, projects: 5 }), undefined);
  const hero = landingHero(category, { awards: 3, projects: 1200 })!;
  assert.deepEqual(hero.stats, [{ value: '1,200', label: 'projects' }, { value: '3', label: 'awards' }]);
  assert.equal(hero.lede, 'd');
});

test('the emoji the event page draws are in the emoji font (scripts/emoji-font/emoji.txt)', async () => {
  const { readFileSync } = await import('node:fs');
  const inFont = new Set([...readFileSync('scripts/emoji-font/emoji.txt', 'utf8').split('\n').filter((l) => !l.trimStart().startsWith('#')).join('')].filter((c) => c.trim()));
  const { KIND_EMOJI, PAGE_EMOJI } = await import('./project-page.ts');
  const used = [...THEMES.map((t) => t.emoji), ...Object.values(KIND_EMOJI), ...Object.values(PAGE_EMOJI), ...AWARDS.flatMap((d) => (d.emoji ? [d.emoji] : [])), ...CATEGORIES.flatMap((c) => (c.landing?.emoji ? [c.landing.emoji] : []))];
  for (const e of used) for (const ch of e) assert.ok(ch === '\uFE0F' || inFont.has(ch), `${e} is not in emoji.txt: add it and run scripts/emoji-font/build.sh`);
});

test('every award has an id of its event, and a ranked place a rank', () => {
  for (const d of AWARDS) assert.ok(d.id.startsWith(d.event + '-'), d.id);
  assert.equal(new Set(AWARDS.map((d) => d.id)).size, AWARDS.length);
  assert.deepEqual(AWARDS.filter((d) => d.rank).map((d) => d.rank), [1, 2, 3]);
});

test('scanBadges reads plain, encoded and mixed-case badge addresses, once each', () => {
  const raw = [
    '[![x](https://relatedb.ai/badges/hackathon-26-first/Acme/Tool.svg)](https://relatedb.ai/projects/hackathon-26/)',
    '![y](https://img.shields.io/endpoint?url=https%3A%2F%2Frelatedb.ai%2Fbadges%2Fhackathon-26-second%2Facme%2Fother.json)',
    'https://relatedb.ai/badges/hackathon-26-first/acme/tool.json',
    'https://relatedb.ai/badges/hackathon-26-first/acme/tool.compact.svg',
    'https://relatedb.ai/projects/hackathon-26/',
  ].join('\n');
  assert.deepEqual(scanBadges(raw), [
    { award: 'hackathon-26-first', repo: 'acme/tool' },
    { award: 'hackathon-26-second', repo: 'acme/other' },
  ]);
  assert.deepEqual(scanBadges('100% sure %E0%A4%A'), []); // undecodable text is no error
});

test('flagClaims reports another repository\'s badge and an award not held, and passes a held one', () => {
  const claims = [
    { award: 'hackathon-26-first', repo: 'acme/tool' },
    { award: 'hackathon-26-second', repo: 'acme/tool' },
    { award: 'hackathon-26-first', repo: 'x/y' },
  ];
  assert.deepEqual(flagClaims('Acme/Tool', claims, ['hackathon-26-first']).map((f) => f.kind), ['unearned', 'someone-elses']);
});

test('a README of only a badge is none, but its claims are kept; claims round-trip and flag', async () => {
  const fetchFn = (async () => new Response('[![b](https://relatedb.ai/badges/hackathon-26-first/a/plain.svg)](https://relatedb.ai)')) as unknown as typeof fetch;
  const r = await fetchReadme('a/plain', {}, fetchFn);
  assert.equal(r.status, 'none');
  assert.deepEqual(r.status === 'none' ? r.badges : null, [{ award: 'hackathon-26-first', repo: 'a/plain' }]);
  const store = await fixture();
  recordBadgeClaims(store, new Map([['a/plain', ['hackathon-26-first|a/plain', 'hackathon-26-first|a/shown']]]));
  assert.deepEqual(badgeFlags(store).map((f) => [f.fullName, f.kind]), [['a/plain', 'unearned'], ['a/plain', 'someone-elses']]);
  recordBadgeClaims(store, new Map([['a/plain', []]])); // the README no longer points at any
  assert.deepEqual(badgeFlags(store), []);
});

test('badges: the address is lowercase, the SVG and JSON carry the words, and held badges are those of shown projects', async () => {
  assert.equal(badgePath('hackathon-26-first', 'Acme/Tool.X'), '/badges/hackathon-26-first/acme/tool.x');
  const { label, message } = badgeText({ title: 'First place', rank: 1 }, 'Relate Hackathon 2026');
  assert.equal(message, '1st place');
  const svg = badgeSvg(label, '<&>', 'gold', 'medal-1');
  const compact = badgeSvg(label, message, 'gold', 'medal-1', true);
  assert.equal((compact.match(/<circle/g) ?? []).length, 3); // the event's node, the award's, and the disc under the emoji
  assert.doesNotMatch(compact, /<text/); // icon-only: the words are in the title and the aria-label
  assert.match(compact, /aria-label="Relate Hackathon 2026: 1st place"/);
  assert.match(badgeSvg(label, message, 'gold', 'medal-1'), />1st place</);
  assert.match(svg, /Twemoji/); // the emoji artwork is credited in every file
  assert.doesNotMatch(svg, /<text[^>]*>Relate Hackathon/); // the glyph stands for the word
  assert.match(svg, /aria-label="Relate Hackathon 2026: &lt;&amp;&gt;"/);
  assert.deepEqual(badgeJson(label, message, 'gold'), { schemaVersion: 1, label, message, color: 'EF9F27', labelColor: '444441' });
  const store = await fixture();
  await verb(store, 'award', 'a/hid', { rest: ['hackathon-26-third'] }); // not shown
  assert.deepEqual(heldBadges(store).map((b) => [b.def.id, b.fullName]), [['hackathon-26-first', 'a/shown']]);
});
