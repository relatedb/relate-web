// The projects browser (ADR-0076): GitHub repositories tagged with the `relate` topic, listed
// and ranked. Pure (no store, no Node imports): the selection and the types. The store is projects-store.ts.
import type { IconKey } from './badge-icons.ts';

/** A repository as the page shows it. */
export interface Project {
  fullName: string;
  url: string;
  description: string;
  stars: number;
  language: string | null;
  /** ISO timestamp of the last push. */
  pushedAt: string;
  /** ISO timestamp the repository was created at; absent until a refresh has read it. */
  createdAt?: string;
  /** The repository's topics, lowercase and sorted (set by `select`; not read back for the page). */
  topics?: string[];
  /**
   * The README as the refresh last saw it: the key of its cleaned excerpt (null: no README) and the
   * push it was read at. Set only when the refresh read it; absent leaves what the store has.
   */
  readme?: { key: string | null; pushedAt: string };
  /** One plain sentence on what the project is for, written by the review from its README; shown when the description is empty. */
  summary?: string | null;
  /** Set by a person: shown first on the project's category page (ADR-0086). The refresh and the review never write it. */
  featured?: boolean;
  /** The id of the project's one category (see CATEGORIES), set by the review; absent when none fits (ADR-0086). */
  category?: string;
  /** Features the review saw that are not what the project is for (an MCP server, a CLI, offline use): free tags, recorded and not yet used (ADR-0086). */
  features?: string[];
  /** Set for the project's own repositories (the `relatedb` organization), which are listed apart. */
  official?: boolean;
  /** Where the project came from (ADR-0079): found by the topic search, the organization's own, or added on purpose. */
  source?: Source;
  /** What the project is to relate: software that supports it, software for working with it, or an application built with it. */
  kind?: Kind;
  /** For a curated project, one sentence on how it supports relate and where that is documented. */
  note?: string | null;
  docsUrl?: string | null;
  /** Its demo videos (addresses). */
  videos?: string[] | null;
  /** The events it took part in, each with the address of its entry there (Devpost, for the hackathon; empty when it has none): the `PARTICIPATED_IN` edges. */
  events?: { id: string; url: string }[];
  /** The website its author set on the repository (GitHub's own `homepage`), read by the refresh; null when none or when it only points back at the repository. */
  homepage?: string | null;
  /** Reading about it: blog posts, papers, anything linkable. A layer of ours over GitHub's facts; nothing refreshes it. */
  publications?: string[] | null;
  /** For a curated pair: the fork that maintains the integration. `pushedAt` is then the fork's. */
  fork?: { fullName: string; url: string } | null;
  /** Ids of the awards it holds (AWARDS), set by a person. */
  awards?: string[];
}

export const SOURCES = ['discovered', 'official', 'curated'] as const;
export type Source = (typeof SOURCES)[number];
export const KINDS = ['integration', 'tool', 'app'] as const;
export type Kind = (typeof KINDS)[number];

/**
 * A collection is a section of the catalogue with a page of its own, `/projects/<id>/` (ADR-0079). An
 * event's collection holds the projects that took part in it: an explicit `PARTICIPATED_IN` edge from the
 * project to the event (ADR-0085), never deduced from a tag or a date. Layout, not data, so it is defined
 * here and not in the graph. `listed` is whether the page is linked from the site and indexed: off, it is
 * reachable by its address only.
 */
export interface Collection {
  id: string;
  label: string;
  description: string;
  /** The event the collection is: its id names the `Event` node the projects point at, and the awards open the page with a hero of winners. */
  event: string;
  /** How many builders took part, from the organisers (Devpost): the figures the home banner and the landing page both quote. Not derivable from the catalogue. */
  participants?: number;
  /** How many projects were submitted, from the organisers (Devpost): the figure the banner and the hero quote. The catalogue's own count of entries can differ (a few submissions have no public repository). */
  submissions?: number;
  /** The words of the collection's landing page, which replaces the plain heading (ADR-0080): the line above the title, the sentence under it, and the mascot beside it. */
  landing?: { kicker: string; emoji?: string; lede: string; art?: { src: string; alt: string; width: number; height: number } };
  /** A short paragraph about the collection, with where to read more. */
  about?: { text: string; url: string; linkLabel: string };
  listed: boolean;
}

export const COLLECTIONS: Collection[] = [
  {
    id: 'hackathon-26',
    label: 'Relate Hackathon 2026',
    description: 'Projects built for the Relate Hackathon 2026, with its winners.',
    event: 'hackathon-26',
    participants: 1976,
    submissions: 732,
    landing: {
      kicker: 'The winners',
      emoji: '🎉',
      lede: 'Builders from around the world put Relate to work on phones, in browsers, behind MCP servers and inside agent workflows. These are the projects that stood out.',
      art: { src: '/img/13-hackathon-crowd.webp', alt: 'A crowd of Archies, the Relate mascot, building together: typing on laptops, sharing a screen, holding up apps, and lifting one of their own with a trophy.', width: 1400, height: 638 },
    },
    about: {
      text: 'A month-long online event celebrating the launch of Relate by Neo4j at NODES 2026. The challenge, "Context, connected": build a project that shows how connected data helps agents, apps, or people find and use the relationships that matter.',
      url: 'https://relate.devpost.com',
      linkLabel: 'The hackathon on Devpost',
    },
    listed: false,
  },
];

/**
 * An award a project can hold (ADR-0080): a ranked place (`rank`, held by one project) or a named
 * award. Which exist is decided with the judging; a typo in the graph must not create one, so the CLI
 * checks against this list.
 */
export interface AwardDef {
  id: string;
  event: string;
  title: string;
  /** 1 for first place; none for a named award. */
  rank?: number;
  /** The emoji in its badge (badge-icons.ts). */
  icon: IconKey;
  /** For a named award that has sections on the event's page: the heading its holders are listed under. */
  group?: string;
  /** An emoji (scripts/emoji-font/emoji.txt) drawn beside the group's heading on the event's page. */
  emoji?: string;
}

export const AWARDS: AwardDef[] = [
  { id: 'hackathon-26-first', event: 'hackathon-26', title: 'First place', rank: 1, icon: 'medal-1' },
  { id: 'hackathon-26-second', event: 'hackathon-26', title: 'Second place', rank: 2, icon: 'medal-2' },
  { id: 'hackathon-26-third', event: 'hackathon-26', title: 'Third place', rank: 3, icon: 'medal-3' },
  { id: 'hackathon-26-community-choice', event: 'hackathon-26', title: 'Community choice', icon: 'heart' },
  // One award for every heading of the honorable mentions, so a project holds one badge that reads
  // "Honorable mention" and the page needs no field beside the award to know the section.
  { id: 'hackathon-26-honorable-games', event: 'hackathon-26', title: 'Honorable mention', icon: 'ribbon', group: 'Games and interactive worlds', emoji: '🎮' },
  { id: 'hackathon-26-honorable-memory', event: 'hackathon-26', title: 'Honorable mention', icon: 'ribbon', group: 'Agent memory', emoji: '🧠' },
  { id: 'hackathon-26-honorable-tools', event: 'hackathon-26', title: 'Honorable mention', icon: 'ribbon', group: 'Developer, security and ops tools', emoji: '🛠️' },
  { id: 'hackathon-26-honorable-civic', event: 'hackathon-26', title: 'Honorable mention', icon: 'ribbon', group: 'Civic, legal and science', emoji: '🏛️' },
  { id: 'hackathon-26-honorable-everyday', event: 'hackathon-26', title: 'Honorable mention', icon: 'ribbon', group: 'Everyday life, health and hobbies', emoji: '🏡' },
];

/** The awards of one event in the order a hero shows them: places by rank, then the named awards as listed. */
export const awardsOf = (event: string): AwardDef[] =>
  AWARDS.filter((a) => a.event === event).sort((x, y) => (x.rank ?? Infinity) - (y.rank ?? Infinity));

/** The fields the GitHub search API returns that the selection reads. */
export interface RawRepo {
  full_name: string;
  html_url: string;
  description: string | null;
  homepage?: string | null;
  stargazers_count: number;
  language: string | null;
  pushed_at: string;
  created_at?: string;
  fork: boolean;
  archived: boolean;
  private?: boolean;
  topics?: string[];
  owner: { login: string };
}

/** The GitHub organization of the project's own repositories: listed as Official, not among the community's. */
export const OFFICIAL_OWNER = 'relatedb';

/** Owners left out of the community lists: the project's own repositories. */
export const EXCLUDED_OWNERS = [OFFICIAL_OWNER];

/**
 * Whether the page is public in the sitemap and to search engines. On now that the navbar and
 * footer link it; turn it off to take it back to an unlisted preview.
 */
export const PROJECTS_LISTED = true;

/**
 * The categories a project can be filed under (ADR-0086): what it is for, to whoever consumes it, never
 * how it is built or shipped (an MCP server, a CLI, a REST interface, a WebAssembly build and a
 * local-first design are features any project can have, not purposes). A project has one, or none
 * when the review cannot place it. One word each, named as an app store would. `audience` says who
 * the category is for: `developer` for the four that hold tools and integrations, `people` for the
 * rest; it is for reading and for the review's prompt, and `kind` (not the category) is what a
 * project's audience is. The ids are the lower-cased labels. The hint is for the model; the label is
 * for the page. `emoji` (scripts/emoji-font/emoji.txt) goes before the label wherever a page draws
 * a category as a heading or chip. `lede` is the sentence under the title on the category's page, which is
 * listed (`listed`: linked from /projects/, in the sitemap, indexed) once a person turns it on; off, it is reachable by its address only.
 */
/** The emoji of a category that is drawn as the Relate mark instead (components/Emoji.astro). */
export const RELATE_MARK = 'mark:relate';

export const CATEGORIES = [
  { id: 'developer', emoji: '💻', label: 'Developer', audience: 'developer', hint: 'helps a developer, or the coding agent they work with, understand and change code: change impact, code maps, release and review checks, debugging, infrastructure; not tools about Relate itself (relate) and not infrastructure for building agents (agents or memory)', lede: 'Tools that help you, and the coding agents you work with, understand a codebase and change it safely: what depends on what, what a change will break, what to check before it ships.', listed: true },
  { id: 'relate', emoji: RELATE_MARK, label: 'Relate', audience: 'developer', hint: 'works with Relate or its graphs: workbenches and explorers, client libraries and SDKs, packaging, Cypher query tools (explaining, debugging, generating), migration between versions or from Neo4j, examples and tutorials, integrations with frameworks', lede: 'Everything for working with Relate itself: workbenches and explorers, client libraries, packaging, Cypher tools, examples and integrations.', listed: true },
  { id: 'agents', emoji: '🤖', label: 'Agents', audience: 'developer', hint: 'the layer under an AI agent for people who build agents: coordination between agents, tool selection, guardrails and permissions, provenance, checkpoints and replay; not memory (memory)', lede: 'The layer under an AI agent, for people who build agents: guardrails, coordination, tool selection, provenance and replay.', listed: true },
  { id: 'memory', emoji: '🧠', label: 'Memory', audience: 'developer', hint: 'storing what an agent, a team or a person knows and giving it back: an agent\'s long-term recall, a project\'s history and decisions, a person\'s notes and journal; not a project that only uses memory to do something else', lede: 'Software that remembers: an agent\'s long-term recall, a project\'s history and decisions, a person\'s notes, all kept as a graph.', listed: true },
  { id: 'business', emoji: '💼', label: 'Business', audience: 'people', hint: 'running a company: sales, marketing, customer support, pricing, organisational knowledge, offboarding and handoffs, events and conferences, small-business tools; not physical operations (industry)', lede: 'Apps for running a company: sales, support, organisational knowledge, events and the handoffs that keep a team moving.', listed: true },
  { id: 'industry', emoji: '🏗️', label: 'Industry', audience: 'people', hint: 'physical operations: supply chains, manufacturing, logistics, maintenance, energy and utilities, infrastructure and networks, construction, aviation and aerospace engineering', lede: 'Apps for physical operations: supply chains, factories, logistics, energy, infrastructure and the engineering behind them.', listed: true },
  { id: 'finance', emoji: '📈', label: 'Finance', audience: 'people', hint: 'money: tax, accounting, insurance and claims, trading and markets, crypto, fraud and anti-money-laundering', lede: 'Apps for money: tax, accounting, insurance, markets, and the fraud and laundering patterns hidden in connected accounts.', listed: true },
  { id: 'legal', emoji: '⚖️', label: 'Legal', audience: 'people', hint: 'law and rules to follow: legal research, contracts, regulation, compliance and certification, privacy law, licences, sanctions and export control', lede: 'Apps for the rules: legal research, contracts, regulation, compliance and licences, with each answer traced to its source.', listed: true },
  { id: 'security', emoji: '🔐', label: 'Security', audience: 'people', hint: 'protecting people and systems: threat intelligence, supply-chain security, scams and phishing, forensics, incident response, privacy', lede: 'Apps that protect people and systems: threat intelligence, supply-chain risk, scams, incident response and privacy.', listed: true },
  { id: 'health', emoji: '🩺', label: 'Health', audience: 'people', hint: 'medicine and wellbeing: drugs and interactions, clinical trials, hospitals, care records, personal health and safety; food safety, allergens and product recalls (a recalled food, drug or product traced to the people it could harm) belong here', lede: 'Apps for medicine and wellbeing: drugs, trials, care, food safety and recalls.', listed: true },
  { id: 'education', emoji: '🎓', label: 'Education', audience: 'people', hint: 'learning and teaching: study and exam planning, language learning, training, scholarships and student tools', lede: 'Apps for learning and teaching: study plans, languages, training, and the paths between what you know and what comes next.', listed: true },
  { id: 'research', emoji: '🔬', label: 'Research', audience: 'people', hint: 'science and scholarship: literature, research integrity, evidence and provenance, ecology, genomics, astronomy, data analysis, investigations', lede: 'Apps for science and scholarship: literature, evidence, provenance, data analysis, and tracing a claim back to its source.', listed: true },
  { id: 'civic', emoji: '🏛️', label: 'Civic', audience: 'people', hint: 'public life: government services, benefits, zoning and land use, transit and cities, water, disaster response, the environment, charity', lede: 'Apps for public life: government services, transit, cities, water, the environment and charity.', listed: true },
  { id: 'productivity', emoji: '✅', label: 'Productivity', audience: 'people', hint: 'getting things done: notes, tasks, planning, team knowledge and handoffs, careers and job search', lede: 'Apps for getting things done: notes, tasks, planning, team handoffs and careers.', listed: true },
  { id: 'lifestyle', emoji: '🏡', label: 'Lifestyle', audience: 'people', hint: 'home and daily life: family, food, travel, shopping, moving house, hobbies', lede: 'Apps for home and daily life: family, food, travel, shopping and hobbies.', listed: true },
  { id: 'entertainment', emoji: '🎭', label: 'Entertainment', audience: 'people', hint: 'film, television, music, books, photos, games and sport', lede: 'Apps for fun: film, television, music, books, photos, games and sport.', listed: true },
  { id: 'reference', emoji: '📚', label: 'Reference', audience: 'people', hint: 'looking things up: encyclopaedias, history, museums, catalogues and knowledge bases for readers', lede: 'Apps for looking things up: history, encyclopaedias, catalogues and knowledge bases for readers.', listed: true },
] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_IDS: readonly string[] = CATEGORIES.map((c) => c.id);
/**
 * Bumped when the categories or their hints change in a way that should relabel every project: a
 * project reviewed under an earlier revision is reviewed again by the next refresh, and its pins stay.
 */
export const CATEGORIES_REVISION = 2;
/** Most features recorded on one project. */
export const FEATURES_MAX = 6;

export const DESCRIPTION_MAX = 200;

const clip = (s: string) => (s.length > DESCRIPTION_MAX ? `${s.slice(0, DESCRIPTION_MAX - 1).trimEnd()}…` : s);

/**
 * The website an author set on a repository, as an address to link to: a bare domain gets https, anything
 * that is not a web address is dropped, and so is one that only points back at GitHub (the repository's own page).
 */
export function cleanHomepage(raw: string | null | undefined): string | null {
  const text = (raw ?? '').trim();
  if (!text || /\s/.test(text)) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (!u.hostname.includes('.')) return null;
    if (u.hostname === 'github.com' || u.hostname === 'www.github.com') return null;
    return u.href;
  } catch {
    return null;
  }
}

/**
 * The repositories worth listing: not a fork, archived or private, and not owned by the project.
 * A description is not required: the README says what a project is for, and a repository with
 * neither is left out by the refresh once it has looked (scripts/projects.ts). Names compare case-insensitively, as GitHub's do.
 * A repository to leave out by hand is marked `hidden` in the store, not here.
 */
export function select(raw: RawRepo[]): Project[] {
  const owners = new Set(EXCLUDED_OWNERS.map((o) => o.toLowerCase()));
  const seen = new Set<string>();
  const out: Project[] = [];
  for (const r of raw) {
    const description = (r.description ?? '').replace(/\s+/g, ' ').trim();
    const key = r.full_name.toLowerCase();
    if (r.fork || r.archived || r.private) continue;
    if (owners.has(r.owner.login.toLowerCase()) || seen.has(key)) continue;
    seen.add(key);
    out.push({
      fullName: r.full_name,
      url: r.html_url,
      description: clip(description),
      stars: r.stargazers_count,
      language: r.language,
      pushedAt: r.pushed_at,
      createdAt: r.created_at,
      homepage: cleanHomepage(r.homepage),
      topics: [...new Set((r.topics ?? []).map((t) => t.toLowerCase()))].sort(),
    });
  }
  return out;
}

/**
 * The project's own repositories, from the organization's public listing: not a fork, archived or
 * private. Unlike a community project they need no description (a tap or a bucket may have none)
 * and no model screen: the project owns them.
 */
export function selectOfficial(raw: RawRepo[]): Project[] {
  const owner = OFFICIAL_OWNER.toLowerCase();
  const out: Project[] = [];
  for (const r of raw) {
    if (r.fork || r.archived || r.private || r.owner.login.toLowerCase() !== owner) continue;
    out.push({
      fullName: r.full_name,
      url: r.html_url,
      description: clip((r.description ?? '').replace(/\s+/g, ' ').trim()),
      stars: r.stargazers_count,
      language: r.language,
      pushedAt: r.pushed_at,
      homepage: cleanHomepage(r.homepage),
      topics: [...new Set((r.topics ?? []).map((t) => t.toLowerCase()))].sort(),
      official: true,
    });
  }
  return out;
}
