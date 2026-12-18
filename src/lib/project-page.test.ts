import assert from 'node:assert/strict';
import test from 'node:test';

import { addLinkUrl, indexable, ownerOf, ownerPath, projectLinks, projectPath } from './project-page.ts';
import type { Project } from './projects.ts';

const proj = (fullName: string, stars: number, category: string | undefined, extra: Partial<Project> = {}): Project => ({ fullName, url: `https://github.com/${fullName}`, description: '', stars, language: null, pushedAt: '2026-12-01T00:00:00Z', category, ...extra });

test('a project page is lowercase, like its badge addresses, under its owner\'s "@"', () => {
  assert.equal(projectPath('TivasTreasures-Ops/Just-Fries'), '/projects/@tivastreasures-ops/just-fries/');
  assert.equal(ownerPath('TivasTreasures-Ops'), '/projects/@tivastreasures-ops/');
  assert.equal(ownerOf('TivasTreasures-Ops/Just-Fries'), 'TivasTreasures-Ops');
});

test('no address of ours begins with "@": that is an owner\'s, and a GitHub login cannot contain one', async () => {
  const { COLLECTIONS, CATEGORIES } = await import('./projects.ts');
  for (const id of [...COLLECTIONS.map((c) => c.id), ...CATEGORIES.map((c) => c.id)]) assert.ok(!id.startsWith('@'), id);
});

test('only official, curated and awarded projects are indexed', () => {
  assert.equal(indexable({}), false);
  assert.equal(indexable({ awards: [] }), false);
  assert.equal(indexable({ awards: ['hackathon-26-first'] }), true);
  assert.equal(indexable({ official: true }), true);
  assert.equal(indexable({ source: 'official' }), true); // the store's rows carry `source`, not `official`
  assert.equal(indexable({ source: 'curated' }), true);
  assert.equal(indexable({ events: [{ id: 'hackathon-26', url: '' }] }), true);
  assert.equal(indexable({ events: [] }), false);
});

test('displayName takes the name an entry opens its description with, else the repository name in words', async () => {
  const { displayName } = await import('./project-page.ts');
  assert.deepEqual(displayName({ fullName: 'ma3u/relate-hackathon-team', description: 'MyHealthCoach: my lab reports', summary: null }), { name: 'MyHealthCoach', blurb: 'My lab reports' });
  assert.deepEqual(displayName({ fullName: 'vine-context/vine-context', description: 'Vine Context – P2P shared graphs.', summary: null }), { name: 'Vine Context', blurb: 'P2P shared graphs.' });
  assert.deepEqual(displayName({ fullName: 'alterminder/karto', description: 'MCP context graph proxy sits between an agent and its servers.', summary: null }), { name: 'Karto', blurb: 'MCP context graph proxy sits between an agent and its servers.' });
});

test('shownCategories draws the one category of a project, or none', async () => {
  const { shownCategories } = await import('./project-page.ts');
  assert.deepEqual(shownCategories({ category: 'memory' }), ['memory']);
  assert.deepEqual(shownCategories({}), []);
});

test('projectLinks: the website first, then the videos, what is written about it, and the entries in events; the words and the mark come from the address', () => {
  assert.deepEqual(projectLinks({}), []);
  const links = projectLinks({ homepage: 'https://www.demo.example.com/app', events: [{ id: 'hackathon-26', url: 'https://relate.devpost.com/submissions/1-x' }], videos: ['https://youtu.be/abc'], publications: ['https://dev.to/a/post'] });
  assert.deepEqual(links.map((l) => [l.kind, l.host, l.icon]), [['site', 'demo.example.com', 'link'], ['video', 'youtu.be', 'youtube'], ['read', 'dev.to', 'read'], ['event', 'relate.devpost.com', 'devpost']]);
  assert.equal(projectLinks({ videos: ['https://vimeo.com/1'] })[0].icon, 'play');
  assert.deepEqual(projectLinks({ events: [{ id: 'x', url: '' }] }), [], 'an entry with no page of its own draws no link');
});

test('addLinkUrl opens the form with the repository in the title and the field', () => {
  const u = new URL(addLinkUrl('o/r'));
  assert.equal(u.pathname, '/relatedb/relate-web/issues/new');
  assert.deepEqual([u.searchParams.get('template'), u.searchParams.get('project'), u.searchParams.get('title')], ['add-a-link.yml', 'o/r', 'Add a link to o/r']);
});
