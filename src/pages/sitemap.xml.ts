// /sitemap.xml: the home page, the cookbook and every recipe, the docs
// landing and every docs page, generated so new pages are listed without a
// hand edit, each with its last change (`lastmod`, from git: src/lib/docs/content.ts).
// URLs name relatedb.ai, as the home page's canonical link does (LAUNCH.md). The
// blog and its posts are listed once a post is published (ADR-0073); /projects/ once
// it is linked from the site (PROJECTS_LISTED, ADR-0076).
import { join } from 'node:path';

import type { APIRoute } from 'astro';

import { CANONICAL_ORIGIN } from '../lib/cookbook/links.ts';
import { COOKBOOK_DIR } from '../lib/cookbook/load.ts';
import { cookbook } from '../lib/cookbook/site.ts';
import { lastUpdated } from '../lib/docs/content.ts';
import { docsSite } from '../lib/docs/site.ts';
import { isListed, isoDate, postPath, posts } from '../lib/blog.ts';
import { CATEGORIES, COLLECTIONS, PROJECTS_LISTED } from '../lib/projects.ts';
import { fetchedAt, openStore, ranked } from '../lib/projects-store.ts';
import { indexable, ownerOf, ownerPath, projectPath } from '../lib/project-page.ts';

// The pages of the projects that are indexed (ADR-0085), with the day each was last pushed.
function projectEntries(fallback: string): { path: string; modified: string }[] {
  const store = openStore(undefined, { readOnly: true });
  const indexed = [...ranked(store, 'stars', 'community'), ...ranked(store, 'stars', 'official')].filter(indexable);
  const owners = new Map<string, string>();   // an owner's page is listed with the day its latest indexed project was pushed
  for (const p of indexed) {
    const day = p.pushedAt?.slice(0, 10) ?? fallback;
    const key = ownerPath(ownerOf(p.fullName));
    if (!owners.has(key) || day > owners.get(key)!) owners.set(key, day);
  }
  return [
    ...indexed.map((p) => ({ path: projectPath(p.fullName), modified: p.pushedAt?.slice(0, 10) ?? fallback })),
    ...[...owners].map(([path, modified]) => ({ path, modified })),
  ];
}

export const GET: APIRoute = async () => {
  const { pages } = await cookbook();
  const docs = await docsSite();
  const blog = (await posts()).filter(isListed);
  // The home page, the cookbook index and the docs landing change with the release.
  const release = docs.engine.date;
  const entries: { path: string; modified: string }[] = [
    { path: '/', modified: release },
    { path: '/cookbook/', modified: release },
    ...pages.map((p) => ({ path: `/cookbook/${p.recipe.slug}/`, modified: lastUpdated(join(COOKBOOK_DIR, `${p.recipe.slug}.md`)) })),
    { path: '/docs/', modified: release },
    ...docs.pages.filter((p) => p.section !== null).map((p) => ({ path: p.url, modified: p.lastUpdated })),
    ...docs.generated.map((g) => ({ path: g.url, modified: g.lastUpdated })),
    ...(blog.length
      ? [{ path: '/blog/', modified: isoDate(blog[0].data.updated ?? blog[0].data.date) }, ...blog.map((p) => ({ path: postPath(p), modified: isoDate(p.data.updated ?? p.data.date) }))]
      : []),
    ...(PROJECTS_LISTED ? [{ path: '/projects/', modified: fetchedAt(openStore(undefined, { readOnly: true })) ?? release }] : []),
    // The category and collection pages a person has listed (ADR-0086), each as fresh as the last refresh.
    ...(PROJECTS_LISTED ? [...CATEGORIES, ...COLLECTIONS].filter((c) => c.listed).map((c) => ({ path: `/projects/${c.id}/`, modified: fetchedAt(openStore(undefined, { readOnly: true })) ?? release })) : []),
    ...(PROJECTS_LISTED ? projectEntries(release) : []),
    { path: '/playground/', modified: release },
  ];
  const urls = entries
    .map((e) => `  <url><loc>${CANONICAL_ORIGIN}${e.path}</loc><lastmod>${e.modified}</lastmod></url>`)
    .join('\n');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml' } },
  );
};
