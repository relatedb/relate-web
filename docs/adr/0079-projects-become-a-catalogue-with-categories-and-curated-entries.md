# ADR-0079: `/projects/` becomes a catalogue: categories, kinds and curated entries

Status: Proposed

Date: 2026-12-10

## Context

`/projects/` (ADR-0076) is one list of the GitHub repositories tagged `relate`, with a language and a
theme filter, a random spotlight, and a daily refresh that screens new projects with a model. That was
the right start for a community still being found. The page is now meant to be the landing page of
a catalogue, in the way of an app store: a place people come to find something built on or for relate,
and a place to put their own project. Two audiences matter most, and both are developers: those who
consume projects (a driver, a library, a tool) and those who contribute one.

The single list does not give them a home. A developer looking for what already works with relate has
to read past several hundred applications. The projects most useful to them are often not found by the
topic search at all: a framework that has added support for relate does not carry the `relate` topic,
and a library's README may only mention relate in one section. The Graphiti knowledge-graph framework
is the example, and the first of a shape the page must handle: the project is the upstream repository,
while the support for relate is maintained in a fork of it that the organization keeps. Such an entry is listed because someone
chose it, not because a search found it, and the refresh as written would unlist it the next morning
(ADR-0076 unlists whatever the search stops returning) and the review model has nothing to screen.

The themes the review assigns say what a project is for (ADR-0076). "It works with relate" is not a
purpose; it is what kind of thing a project is, and the earlier rule that a theme is never a
technology or a shipping form still holds.

## Decision

**The graph has three sources of projects, recorded on each as `source`: discovered, curated and official.**
Discovered is today's: found by the topic search, screened by the model, owned by the refresh. Official
is the organization's own repositories. Curated is new: added on purpose by a maintainer with the
CLI of ADR-0078, because the project documents or ships working support for relate in its public
repository. A curated entry is not unlisted when the search stops returning it, is never hidden by the
model (a person chose it; the review still files it under themes and writes its summary), and has its stars, last push and language read from GitHub directly. A
curated project that is also tagged `relate` is one project, with the curated record winning.

**A curated entry can be a pair: the upstream repository and the fork that maintains the integration.**
The upstream says what the project is and how well known it is; the fork is where the relate support
lives and how current it is. They are two repository records joined by an edge, shown as one entry
that links both, with the upstream's identity and the fork's last push. The fork is not listed apart. `add <upstream> --kind <kind> --fork <fork>` records both.
Pairs are the one place forks are tracked on purpose: the selection that leaves forks out of the
discovered and official lists does not apply to a fork that is half of a curated entry.

**Each project has a kind, separate from its themes.** `integration` is software that supports
relate (a driver, a plugin, a framework adapter), `tool` is software for working with relate or with
graphs (an explorer, a library), and `app` is a project built with relate to solve a problem. Kind
is a stored property; a discovered project is an `app` unless a person sets it otherwise. A curated
entry also carries a sentence on how it supports relate and a link to where that is documented.

**A category groups themes and kinds into a section with a page of its own.** A category has an
identifier, a label, the themes it takes and, optionally, the kinds. The first is Developer tools: the
Software engineering and Graph & data tools themes, plus every integration and tool whatever its theme.
Categories are defined in code beside the theme list, not stored in the graph: they are layout, not
fact, so regrouping needs no relabelling run. `/projects/` stays the landing page (category entries,
the spotlight, and the full list), and each category is `/projects/<category>/`, rendered by the same
list with its filters scoped to the category. Further categories are added the same way, later.

**Contributing has two paths, stated on the landing page.** A project tags itself `relate` and is
discovered; an integration or tool is proposed in a pull request that adds it with the CLI, and the
maintainers decide. The entry criterion is the one above: support for relate that the project itself
documents or ships. The footer's statement that community projects are not endorsed stays; curated
entries are shown as listed by the project, official ones as its own.

## Alternatives considered

- **Keep one list and add filters.** The least to build. Rejected: it gives integrations no
  home among hundreds of applications and cannot grow into sections.
- **A separate integrations page outside `/projects/`.** A clean URL for the first audience. Rejected:
  it splits the catalogue and duplicates the list, filters and refresh, and a project can be an
  integration and an app theme at once.
- **Make "integration" a theme.** One mechanism fewer. Rejected: a theme is a purpose the model picks
  from the README; an integration is a fact about the project's relationship to relate, set by a
  person, and mixing them undoes the rule that themes are never forms.
- **Store categories in the graph.** Everything in one place. Rejected: every regrouping would be a
  data migration for what is only layout, and the page would read a second structure to draw sections.
- **Find integrations automatically** from code search or package dependencies. Scales without
  maintainers. Rejected for now: it is noisy, would list unmaintained forks, and curation is how the first
  ones are found; it can feed a proposal list later.

## Consequences

- The refresh's unlist rule and the review's selection change to leave curated and official projects
  alone; a test holds that a curated entry survives a refresh that does not return it.
- Each project gains `source` and `kind` properties and curated ones a note and a link, added through
  query files and verbs (ADR-0078), with no new write path.
- The site gains `/projects/<category>/` pages, sitemap entries, and a nav that still links one
  `/projects/`. The page's markdown twin and agent surfaces are a separate decision.
- `AGENTS.md` describes sources, kinds and categories where it now describes the projects browser.
- A pair needs the CLI to add both repositories in one command, and the page to read both; how the
  entry shows that the fork has fallen behind its upstream is left to the implementation.
- Still open: which categories follow Developer tools, how a category ranks its entries, and whether the
  review should propose a kind for discovered projects.
