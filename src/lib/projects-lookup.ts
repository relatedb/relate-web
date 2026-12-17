// A repository's facts from GitHub, for `npm run projects -- add` (ADR-0078): what the refresh
// would have read had the search found it.
import { cleanHomepage, type Project } from './projects.ts';

type Fetch = (url: string, init?: { headers?: Record<string, string> }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

interface Repo {
  full_name: string;
  html_url: string;
  description: string | null;
  homepage?: string | null;
  stargazers_count: number;
  language: string | null;
  pushed_at: string;
  created_at?: string;
  archived: boolean;
  private?: boolean;
  topics?: string[];
}

/** The repository as a Project; throws when it is missing, private or archived. */
export async function lookupRepo(fullName: string, headers: Record<string, string>, fetchFn: Fetch = fetch as never): Promise<Project> {
  const res = await fetchFn(`https://api.github.com/repos/${fullName}`, { headers });
  if (res.status === 404) throw new Error(`${fullName} is not a public repository on GitHub`);
  if (!res.ok) throw new Error(`GitHub lookup of ${fullName} failed: ${res.status}`);
  const r = (await res.json()) as Repo;
  if (r.private) throw new Error(`${r.full_name} is private`);
  if (r.archived) throw new Error(`${r.full_name} is archived`);
  return {
    fullName: r.full_name,
    url: r.html_url,
    description: (r.description ?? '').replace(/\s+/g, ' ').trim(),
    stars: r.stargazers_count,
    language: r.language,
    pushedAt: r.pushed_at,
    createdAt: r.created_at,
    homepage: cleanHomepage(r.homepage),
    topics: (r.topics ?? []).map((t) => t.toLowerCase()),
  };
}
