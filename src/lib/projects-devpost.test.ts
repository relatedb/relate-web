import assert from 'node:assert/strict';
import test from 'node:test';

import { parseCsv, readSubmissions, repoOf } from './projects-devpost.ts';

const CSV = [
  'Project Title,Submission Url,Video Demo Link,"""Try it out"" Links",Public Git Hub Repo Url,Submitter Email',
  '"A, B",https://relate.devpost.com/submissions/1-a,https://youtu.be/abc,"https://github.com/o/a, https://a.example.com/demo",https://github.com/O/A.git,x@example.com',
  'C,https://relate.devpost.com/submissions/2-c,,,https://github.com/o/c/tree/main,y@example.com',
  'D,https://relate.devpost.com/submissions/3-d,,,https://d.github.io/,z@example.com',
  'A again,https://relate.devpost.com/submissions/4-a,,,https://github.com/o/a,w@example.com',
].join('\r\n');

test('parseCsv reads quoted commas and doubled quotes', () => {
  assert.deepEqual(parseCsv('a,"b,c","d ""e"""\nf,g,h'), [['a', 'b,c', 'd "e"'], ['f', 'g', 'h']]);
});

test('repoOf takes owner/name from a repository address and nothing else', () => {
  assert.equal(repoOf('https://github.com/o/a.git'), 'o/a');
  assert.equal(repoOf('https://github.com/o/c/tree/main'), 'o/c');
  assert.equal(repoOf('https://d.github.io/'), null);
});

test('readSubmissions keeps the public columns only, one per repository, with the repository and video left out of the links', () => {
  const { submissions, skipped } = readSubmissions(CSV);
  assert.equal(skipped, 1);
  assert.deepEqual(submissions, [
    { fullName: 'O/A', devpostUrl: 'https://relate.devpost.com/submissions/1-a', videoUrl: 'https://youtu.be/abc', links: ['https://a.example.com/demo'] },
    { fullName: 'o/c', devpostUrl: 'https://relate.devpost.com/submissions/2-c', videoUrl: null, links: [] },
  ]);
  assert.ok(!JSON.stringify(submissions).includes('example.com/x'), 'no email in the result');
});
