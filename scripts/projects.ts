// Refreshes the projects store, src/data/projects.relate: the GitHub repositories tagged with the
// `relate` topic (ADR-0076). `npm run projects:refresh`; the Projects refresh workflow runs it
// daily. Reads GITHUB_TOKEN or GH_TOKEN when set (a higher rate limit); the search needs none.
// READMEs are read for community projects new or pushed since the last read (projects-readme.ts); a
// project with neither a description nor a README is left out. New and changed projects are then screened by a model (ANTHROPIC_API_KEY; without it they stay
// pending, which keeps a new one off the page).
import { OFFICIAL_OWNER, select, selectOfficial, type RawRepo } from '../src/lib/projects.ts';
import { anthropicCall, review } from '../src/lib/projects-review.ts';
import { fetchReadmes, type ReadmeResult } from '../src/lib/projects-readme.ts';
import { CATEGORIES } from '../src/lib/projects.ts';
import { lookupRepo } from '../src/lib/projects-lookup.ts';
import { applyVerdicts, badgeFlags, curatedNames, excludedNames, hiddenByModel, knownReadmes, openStore, recordBadgeClaims, refreshCurated, categorySummary, toReview, unshownAwards, upsert } from '../src/lib/projects-store.ts';

const TOPIC = 'relate';
const PAGE = 100;
const MAX_PAGES = 10; // the search API returns at most 1000 results

const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
const headers: Record<string, string> = {
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'relate-web-projects',
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
};

const raw: RawRepo[] = [];
for (let page = 1; page <= MAX_PAGES; page++) {
  const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(`topic:${TOPIC} fork:false archived:false`)}&sort=stars&order=desc&per_page=${PAGE}&page=${page}`;
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`GitHub search failed: ${res.status} ${res.statusText}\n${await res.text()}`);
  const body = (await res.json()) as { items: RawRepo[] };
  raw.push(...body.items);
  if (body.items.length < PAGE) break;
}

// The project's own repositories, from the organization's public listing.
const official: RawRepo[] = [];
for (let page = 1; page <= MAX_PAGES; page++) {
  const res = await fetch(`https://api.github.com/orgs/${OFFICIAL_OWNER}/repos?type=public&per_page=${PAGE}&page=${page}`, { headers });
  if (!res.ok) throw new Error(`GitHub org listing failed: ${res.status} ${res.statusText}\n${await res.text()}`);
  const body = (await res.json()) as RawRepo[];
  official.push(...body);
  if (body.length < PAGE) break;
}
const ownRepos = selectOfficial(official);
if (official.length > 0 && ownRepos.length === 0) throw new Error(`the organization lists ${official.length} repositories and the selection kept none: refusing to update the store`);

const store = openStore();
const excluded = excludedNames(store);
const community = select(raw).filter((p) => !excluded.has(p.fullName.toLowerCase()));
if (excluded.size) console.log(`excluded: ${excluded.size} repositories kept out by hand`);

// READMEs: read for a community project not read yet or pushed since it was. A failed read changes
// nothing (the stored key stays); a project with neither a description nor a README is left out.
const known = knownReadmes(store);
const toRead = community.filter((p) => known.get(p.fullName)?.pushedAt !== p.pushedAt).map((p) => p.fullName);
const read = await fetchReadmes(toRead, headers);
const excerpts = new Map<string, string>();
const readmeErrors: string[] = [];
const badgeClaims = new Map<string, string[]>(); // the award badges each README read this run points at
for (const p of community) {
  const r: ReadmeResult | undefined = read.get(p.fullName);
  if (!r) continue;
  if (r.status !== 'error') badgeClaims.set(p.fullName, (r.badges ?? []).map((c) => `${c.award}|${c.repo}`));
  if (r.status === 'ok') {
    p.readme = { key: r.key, pushedAt: p.pushedAt };
    excerpts.set(p.fullName, r.excerpt);
  } else if (r.status === 'none') {
    p.readme = { key: null, pushedAt: p.pushedAt };
  } else {
    readmeErrors.push(r.message);
  }
}
const failed = new Set(community.filter((p) => read.get(p.fullName)?.status === 'error').map((p) => p.fullName));
const hasReadme = (p: (typeof community)[number]) => (p.readme ? p.readme.key !== null : known.get(p.fullName)?.key != null);
// A failed read is not evidence of no README: a project the store already has stays listed.
const listable = community.filter((p) => p.description || hasReadme(p) || (failed.has(p.fullName) && known.has(p.fullName)));
console.log(`readmes: ${toRead.length} read, ${readmeErrors.length} failed, ${community.length - listable.length} left out for having neither a description nor a README`);
for (const m of readmeErrors.slice(0, 10)) console.log(`::warning::README: ${m}`);

const projects = [...listable, ...ownRepos];
if (raw.length > 0 && projects.length === ownRepos.length) throw new Error(`the search found ${raw.length} repositories and the selection kept none: refusing to update the store`);

const fetchedAt = new Date().toISOString().slice(0, 10);
upsert(store, projects, fetchedAt);

// Award badges (ADR-0080): the claims in the READMEs read this run are recorded, and every claim that
// does not hold up is reported, with the awards a project holds but nobody can see. Reported only.
recordBadgeClaims(store, badgeClaims);
const flags = badgeFlags(store);
const unseen = unshownAwards(store);
for (const f of flags) console.log(`::warning::badge ${f.fullName} embeds ${f.award} ${f.kind === 'unearned' ? 'without holding it' : `issued to ${f.repo}`}`);
for (const u of unseen) console.log(`::warning::award ${u.award} is held by ${u.fullName}, which is not shown`);
const badgeSummary: string[] = [];
if (flags.length) badgeSummary.push(`- ${flags.length} award badge claim(s) do not hold up (a person decides what each means):`, ...flags.map((f) => `  - \`${f.fullName}\` embeds \`${f.award}\` ${f.kind === 'unearned' ? 'without holding it' : `issued to \`${f.repo}\``}`));
if (unseen.length) badgeSummary.push(`- ${unseen.length} award(s) held by a project that is not shown: ${unseen.map((u) => `\`${u.fullName}\` (${u.award})`).join(', ')}`);

// Curated projects are not found by the search: their stars, last push, language and topics are read
// from GitHub directly. A lookup that fails (renamed, archived, private) changes nothing and is reported.
const curatedFound: Awaited<ReturnType<typeof lookupRepo>>[] = [];
const curatedNamesNow = curatedNames(store);
for (let i = 0; i < curatedNamesNow.length; i += 8) {
  const batch = curatedNamesNow.slice(i, i + 8);
  const results = await Promise.allSettled(batch.map((n) => lookupRepo(n, headers)));
  results.forEach((r, k) => (r.status === 'fulfilled' ? curatedFound.push({ ...r.value, fullName: batch[k] }) : console.log(`::warning::curated ${batch[k]}: ${(r.reason as Error).message}`)));
}
if (curatedFound.length) refreshCurated(store, curatedFound);
if (curatedNamesNow.length) console.log(`curated: ${curatedFound.length} of ${curatedNamesNow.length} read from GitHub`);
console.log(`projects: ${projects.length - ownRepos.length} listed of ${raw.length} tagged '${TOPIC}', and ${ownRepos.length} official of ${official.length} in ${OFFICIAL_OWNER} (${fetchedAt})`);

// The guardrails check: only what is new or changed since its last review.
const summary: string[] = [...badgeSummary];
const items = toReview(store);
// The excerpt of each project to review: read this run, or read now (never read, or a review that failed before).
const curatedSet = new Set(curatedNamesNow); // their READMEs are not read by the search step, so read now
const unread = items.map((i) => i.fullName).filter((n) => !excerpts.has(n) && ((known.get(n)?.key ?? null) !== null || curatedSet.has(n)));
for (const [n, r] of await fetchReadmes(unread, headers)) if (r.status === 'ok') excerpts.set(n, r.excerpt);
for (const i of items) i.readme = excerpts.get(i.fullName) ?? '';
const apiKey = process.env.ANTHROPIC_API_KEY;
if (items.length === 0) {
  console.log('review: nothing new or changed');
} else if (!apiKey) {
  console.log(`::warning::ANTHROPIC_API_KEY is not set: ${items.length} project(s) not reviewed; new ones stay unlisted`);
  summary.push(`- ${items.length} project(s) not reviewed: no API key`);
} else {
  const result = await review(items, anthropicCall(apiKey));
  applyVerdicts(store, result.verdicts, fetchedAt);
  const hidden = result.verdicts.filter((v) => v.verdict === 'hide');
  console.log(`review: ${result.verdicts.length} reviewed, ${hidden.length} hidden, ${result.unreviewed.length} left unreviewed`);
  for (const v of hidden) console.log(`::warning::hidden ${v.fullName} (${v.hiddenAs}): ${v.reason}`);
  for (const e of result.errors) console.log(`::warning::review call failed: ${e}`);
  summary.push(`- Reviewed ${result.verdicts.length} of ${items.length}; hid ${hidden.length}; ${result.unreviewed.length} left for the next run`);
  for (const v of hidden) summary.push(`  - hid \`${v.fullName}\` (${v.hiddenAs}): ${v.reason}`);
}
// The categories the review filed projects under: a table to read before a refresh is merged.
const categories = categorySummary(store);
if (categories.length) {
  const label = new Map<string, string>(CATEGORIES.map((c) => [c.id, c.label]));
  const total = categories.reduce((n, c) => n + (c.id ? 0 : c.count), 0);
  summary.push('', '#### Categories', '', '| Category | Projects | Sample |', '| --- | ---: | --- |');
  for (const c of categories) summary.push(`| ${c.id ? (label.get(c.id) ?? c.id) : '_no category_'} | ${c.count} | ${c.sample.map((n) => `\`${n}\``).join(', ')} |`);
  console.log(`categories: ${categories.filter((c) => c.id).length} in use, ${total} shown projects with no category`);
}
const all = hiddenByModel(store);
if (all.length) summary.push(`- ${all.length} project(s) now hidden by the model in total`);
if (process.env.GITHUB_STEP_SUMMARY && summary.length) {
  const { appendFileSync } = await import('node:fs');
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Projects review\n\n${summary.join('\n')}\n`);
}
