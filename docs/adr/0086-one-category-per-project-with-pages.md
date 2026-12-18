# ADR-0086: Every project has one category, named by one word, with a page of its own

Status: Proposed

Date: 2026-12-18

## Context

`/projects/` lists about 890 projects, each filed under at most two of 15 purpose themes (ADR-0076). The
themes are chips and a filter. ADR-0079 turned the page into a catalogue in the way of an app store, and
ADR-0080 gave an event a page that opens with a hero and continues into the full list. The page a visitor
meets first should work the way an app store's front does: a short row of names that mean something at
once, each opening onto the best of what is in it.

The themes do not do that. A review of every one of the 889 projects (a reading of its description,
summary and, where those were empty, its README) found:

- **Two themes is one theme too many.** 364 projects (41%) have two, and in 334 of those the reviewer
  judged the pair only partly right. Usually one theme is the purpose and the other is a feature or a
  stretch ("agent memory" plus "software engineering" for a code-impact tool).
- **Themes were chosen by mechanism, not purpose.** "Agent memory" (138 projects) and "Agent safety" (86)
  name how a thing is built or what it is used with. An MCP server, a CLI, a REST or GraphQL interface, a
  WebAssembly build, an agent interface, working offline: these are features, never what a project is for.
  Every project here is built on a graph, so "graph" tells a visitor nothing either.
- **Some labels are catch-alls and some domains have no label.** "Software engineering" mixes developer
  tools with domain applications; "Everyday life" holds travel, food, careers, notes and family care;
  "Supply chain & operations" holds industrial, logistics and business work; "Law, compliance &
  regulation" holds legal research, fraud and licence audits. Finance, food, travel, games, sports,
  shopping and news had no home.
- **Seven labels are two things joined by "&" or a comma**: long on a chip, in a heading and in a URL.
- **The audience was never recorded.** Every project is `kind` `app` (ADR-0079), though about a third is
  developer tooling.

"Theme" has also stopped being the right word. ADR-0079 already uses "category" for a collection of
projects that has a page (Developer tools, an event). This ADR calls those **collections**, and uses
**category** for what a project is for, which is what an app store's categories are.

## Decision

**A project has exactly one category.** It is the project's defining purpose, as its consumer would say
it, and nothing else. `THEMES` becomes `CATEGORIES`, `themes` on a project becomes `category` (a single
id), `THEMES_MAX` goes, and `themeOverride` becomes `categoryOverride`, which pins the category against the
review. A project that does not yet have one, or that the review could not place, has none: it is listed,
it is found by search, and it is on no category page.

**A category's label is one word, a noun.** No "&", no "and", no comma. The id is the lower-cased label,
which is also its URL, `/projects/<category>/`. Colliding with a collection's address is checked at build,
as for an event (ADR-0085).

**The audience is `kind`, and the review infers it.** `kind` keeps its three values and gains
definitions:

- `app` is for the people who use what a developer built. A tool for one domain or industry is an app. An
  integration that adds Relate to an existing application is an app.
- `tool` is for developers: a library, a workbench, an explorer, an SDK, a debugger, something that helps
  them build.
- `integration` is for developers: it connects Relate to a framework, runtime or platform they build with.

Tools and integrations are the Developer tools collection (ADR-0079). An app is for visitors browsing by
what they need. The review sets `kind` as well as the category; a person's `set kind` pins it as before.

**There is no such thing as an "MCP server" as a product.** Offering an MCP server, a REST or GraphQL
interface, a CLI, a WebAssembly build, an agent interface or an offline mode is a feature, and the review
classifies by what the project is for, to whoever consumes it. The review also records the features it
sees, as free tags on the project (`features`), but nothing uses them yet: no filter, no chip, no page.
They are kept because the pattern (110 projects mention agent memory, 64 an MCP server) is worth reading
later, and a "pairs well with" suggestion (ADR-0085, deferred) would build on them.

**The categories.** Seventeen. The groups are for reading this ADR and are not stored.

For developers (`tool` or `integration`):

| Category | What belongs |
|---|---|
| Developer | helps a developer, or the coding agent they work with, understand and change code: change impact, code maps, release and review checks, debugging, infrastructure |
| Relate | works with Relate or its graphs: workbenches and explorers, client libraries and SDKs, packaging, Cypher migration, examples, integrations with frameworks |
| Agents | infrastructure for building agents: coordination, tool selection, guardrails, provenance, checkpoints and replay |
| Memory | memory of any kind: an agent's recall, a project's history and decisions, a person's notes and journal |

For people (`app`), named as an app store would:

| Category | What belongs |
|---|---|
| Business | sales, marketing, support, organisational knowledge, events, small-business tools |
| Industry | supply chains, manufacturing, logistics, maintenance, energy, infrastructure, construction |
| Finance | money, tax, accounting, insurance, trading, fraud and anti-money-laundering |
| Legal | law, regulation, compliance, licences, contracts |
| Security | protecting people and systems: threat intelligence, privacy, incident response |
| Health | medicine, care, wellbeing, food safety and recalls |
| Education | learning, teaching, training, scholarships |
| Research | science, papers, data analysis, investigation |
| Civic | government, public services, cities, charity, the environment |
| Productivity | notes, tasks, team knowledge, careers |
| Lifestyle | home, family, food, travel, shopping |
| Entertainment | media, books, music, games, sports |
| Reference | lookups, history, encyclopaedias |

Boundaries the review is told, because they are where it disagreed with itself:

- **Memory is for memory about something.** A project that stores what an agent, a team or a person
  knows and gives it back is Memory, whether the consumer is a coding agent, a workflow agent or a
  person. A project that only uses memory to do something else is whatever that is.
- **Agents is for the layer under an agent:** a guardrail, a coordination protocol, a checkpointer.
- **Developer is about code.** A tool about Relate itself is Relate, and infrastructure for agents is
  Agents.
- **A domain application is its domain.** An export-compliance screen is Legal, a medicine-stock planner
  is Health, however much graph, agent or memory it uses.

**The review reads the README when the description is empty**, and nothing is guessed from a name. Of 30
projects with no description, 27 could be placed from their README. One the review still cannot place
keeps no category.

**A category's page has the shape of an event's (ADR-0080).** It is a collection that takes one category,
rendered by the list with its filters scoped to it, and it opens with a hero: a sentence on what the
category is for, a few featured projects, the most active recently, the most starred. Featured projects
are set by a person on the project (`set`), never by the refresh. A page ships unlisted and unindexed
until a person turns it on, as an event page does, and `/projects/` links the listed ones. 
**Reclassification is a run of the review over every project**, which sets the new category, `kind` and
`features`. A person's `categoryOverride` and `kind` pins survive it. The old `themes` property is
removed once the run is accepted; a pinned `themeOverride` is carried over by a person, since a pin of two
themes has no single answer. A person
reads the diff by category before it is stored.

## Alternatives considered

- **Keep two themes per project, shortened.** The least change. Rejected: two is what made a project's
  place a matter of which half you read, and the review found the second one wrong or a stretch in about
  nine cases in ten.
- **Only rename the themes to one word.** Rejected: the fault is the classification, not the labels.
- **A category for each feature (MCP, local-first, WebAssembly).** Rejected: a feature is how a thing is
  made. It is recorded, and left for later.
- **One Developer category for all of it.** Rejected: it would hold a quarter of the catalogue, and the
  Relate and Memory groups are each distinct enough for a name a visitor would look for.
- **Guess a category from a name.** Rejected: a wrong category is worse than none.

## Consequences

- `THEMES`, `THEMES_MAX`, `themeOverride`, `shownThemes` and the theme chips and filters in the code
  become `CATEGORIES`, `categoryOverride` and the category equivalents. The ADR-0079 "categories" in the
  code are renamed to collections first, so the two meanings do not share a name. This is most of the work.
- The review prompt changes: one category with its definition and the boundaries above, `kind` with its
  definitions, the features to note, and the README when the description is empty. Every project needs a
  second pass through the review, which costs one model run over the catalogue.
- `kind` becomes meaningful for all 889 projects. The Developer tools collection fills from it, so it
  gains the roughly 270 tools the review identified.
- ADR-0080 and ADR-0085 mention a "theme page" (ADR-0086); they mean a category page.
- Featured projects need a field on the project, set by the CLI beside `set`, never by the refresh.
- A test holds that each label is a single word.
- Still open: which pages ship first; whether Developer (about 100 projects) should split; whether a page
  may also scope by kind; and whether Relate (about 20) belongs above the categories rather than among them.
