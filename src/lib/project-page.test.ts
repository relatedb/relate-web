import assert from 'node:assert/strict';
import test from 'node:test';

import { indexable, projectPath, relatedTo } from './project-page.ts';
import type { Project } from './projects.ts';

const proj = (fullName: string, stars: number, themes: string[], extra: Partial<Project> = {}): Project => ({ fullName, url: `https://github.com/${fullName}`, description: '', stars, language: null, pushedAt: '2026-12-01T00:00:00Z', themes, ...extra });

test('a project page is lowercase, like its badge addresses', () => {
  assert.equal(projectPath('TivasTreasures-Ops/Just-Fries'), '/projects/tivastreasures-ops/just-fries/');
});

test('only official, curated and awarded projects are indexed', () => {
  assert.equal(indexable({}), false);
  assert.equal(indexable({ awards: [] }), false);
  assert.equal(indexable({ awards: ['hackathon-26-first'] }), true);
  assert.equal(indexable({ official: true }), true);
  assert.equal(indexable({ source: 'curated' }), true);
});

test('relatedTo: the most starred that share a theme, never the project itself, naming the theme shared', () => {
  const me = proj('a/me', 1, ['health', 'media']);
  const all = [me, proj('b/low', 2, ['media']), proj('c/high', 9, ['health']), proj('d/none', 99, ['civic']), proj('e/untagged', 50, [])];
  assert.deepEqual(relatedTo(all, me).map((r) => [r.p.fullName, r.theme]), [['c/high', 'health'], ['b/low', 'media']]);
  assert.equal(relatedTo(all, me, 1).length, 1);
});
