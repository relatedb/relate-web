// The README side of the projects review (ADR-0076): the text the review model reads beside a
// repository's description. A description is a line the author may never have written; the README
// is where a project says what it is for. Node only (it hashes). `cleanReadme` and `readmeKey`
// are pure; `fetchReadme` takes the fetch function so tests need no network.
import { createHash } from 'node:crypto';
import { scanBadges, type BadgeClaim } from './projects-badges.ts';

/** How much cleaned README the model sees: the title and the opening, where the purpose is. */
export const README_MAX = 2000;

/**
 * The README reduced to what says what the project is: images, badges, HTML, comments and code
 * blocks are dropped, heading marks and link syntax are flattened, whitespace is collapsed, and
 * the start is kept. A README of only badges or markup comes out empty.
 */
export function cleanReadme(raw: string): string {
  const text = raw
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, ' ')
    .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, ' ') // a badge that is a linked image
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ') // an image
    .replace(/<[^>]+>/g, ' ') // HTML tags
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // a link keeps its text
    .replace(/^\s{0,3}#{1,6}\s*/gm, '') // heading marks
    .replace(/^\s*[-*_=]{3,}\s*$/gm, ' ') // rules
    .replace(/[*_`>|]+/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= README_MAX) return text;
  return text.slice(0, README_MAX).replace(/\s+\S*$/, '').trimEnd();
}

/** A short hash of the cleaned excerpt: what a later run compares to see that the README changed. */
export const readmeKey = (excerpt: string): string => createHash('sha256').update(excerpt).digest('hex').slice(0, 16);

export type ReadmeResult =
  /** The cleaned excerpt, its key, and the award badges the raw README points at. An empty excerpt (a README of badges only) is `none`. */
  | { status: 'ok'; excerpt: string; key: string; badges: BadgeClaim[] }
  /** The repository has no README, or one with no text (`badges` still lists any the README points at). */
  | { status: 'none'; badges?: BadgeClaim[] }
  /** The request failed (rate limit, network, server): nothing is known, so nothing changes. */
  | { status: 'error'; message: string };

type Fetch = (url: string, init: { headers: Record<string, string> }) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

/** The README of `owner/name` through the GitHub API, cleaned. */
export async function fetchReadme(fullName: string, headers: Record<string, string>, fetchFn: Fetch = fetch as unknown as Fetch): Promise<ReadmeResult> {
  try {
    const res = await fetchFn(`https://api.github.com/repos/${fullName}/readme`, { headers: { ...headers, Accept: 'application/vnd.github.raw+json' } });
    if (res.status === 404) return { status: 'none' };
    if (!res.ok) return { status: 'error', message: `${fullName}: GitHub ${res.status}` };
    const raw = await res.text();
    const badges = scanBadges(raw); // before cleaning drops the images
    const excerpt = cleanReadme(raw);
    return excerpt ? { status: 'ok', excerpt, key: readmeKey(excerpt), badges } : { status: 'none', badges };
  } catch (e) {
    return { status: 'error', message: `${fullName}: ${e instanceof Error ? e.message : String(e)}` };
  }
}

/** Fetches many READMEs a few at a time, in order of the names. */
export async function fetchReadmes(names: string[], headers: Record<string, string>, fetchFn?: Fetch, concurrency = 8): Promise<Map<string, ReadmeResult>> {
  const out = new Map<string, ReadmeResult>();
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, names.length) }, async () => {
      while (next < names.length) {
        const name = names[next++];
        out.set(name, await fetchReadme(name, headers, fetchFn));
      }
    }),
  );
  return out;
}
