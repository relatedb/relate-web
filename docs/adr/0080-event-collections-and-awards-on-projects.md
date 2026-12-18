# ADR-0080: Events are collections selected by topic, and awards are badges on projects

Status: Proposed

Date: 2026-12-10

> Amended by ADR-0085: an event's category now holds the projects recorded as taking part in it (a `PARTICIPATED_IN` edge); the topic and the creation window below no longer admit a project.

## Context

`/projects/` is becoming a catalogue with categories (ADR-0079). A category there groups themes and
kinds: what a project is for and what it is to relate. The relate hackathon is ending, and its page
needs something neither covers. Its members are the projects a participant tagged for the event, and
its heart is a set of winners and prizes that people decide. Of the roughly 565 listed projects, about
455 carry the event's topic, `relate-neo4j-hackathon`. A few dozen more carry a variant, `relate-hackathon`
or `hackathon`, that a participant may have typed instead.

Membership in an event is a third axis, not a theme (ADR-0076: a theme is a purpose) and not a kind.
Winning is a fact: it is decided once, by people, and must outlast the event, so it belongs with the
project in the graph (ADR-0078) and must not be lost when the daily refresh rewrites the rest. The
page has nowhere to say it, and a hero section of winners needs data to read.

## Decision

**A category may select its members by topic, in addition to themes and kinds.** The category definition
in code (ADR-0079) gains a list of topics, and a project belongs when it carries any of them. The first
event is `hackathon-26`, at `/projects/hackathon-26/`, taking `relate-neo4j-hackathon` and the two
variants. The rule is the topic as the last refresh read it, with no freeze at a deadline: a repository
tagged later joins, one that drops the tag leaves, and a stray (the generic `hackathon` will catch some)
is removed with `exclude`. A project must still carry `relate`, since that is how the refresh finds it.
Later events are a further collection defined the same way.

**An award is a node, and a project holds it by an edge.** `(:Project)-[:AWARDED]->(:Award)`, where an
award has an `id`, the `event` it belongs to, a `title`, and for a ranked place a `rank`. Both kinds are
awards: a ranked place (first, second, third) and a named award ("best use of relate"). A project may
hold several; a named award may go to several projects; a ranked place is held by at most one project in
an event, and the CLI refuses to give one twice. The definitions (id, event, title, rank, order) are in
code beside the categories, as the themes are, because the set is small and named by people and a
typo in a stored label must not create an award. Which awards exist is decided with the judging, and
each is added by a small change to that list.

**Awards are written by the CLI and never by the refresh.** `award <owner/name> <award-id>` adds the edge,
`unaward` removes it and `awards` lists them (ADR-0078, an open verb set). The refresh and the review
never create, change or delete an `AWARDED` edge. Because a verb is idempotent, an award pull request that
collides with a refresh on `graph.json` is resolved as ADR-0078 says: take the base's file and run the
commands again. `award` warns when the project is not shown (hidden, excluded or unlisted), since a
winner nobody can see is a mistake to catch while the person who judged is still there.

**A badge shows wherever the project does.** Every list item and the spotlight carry a project's awards
as badges, on `/projects/` as on the event's page, so recognition outlasts the event.

**A collection with awards opens with a hero of its winners.** The hero lists ranked places in order of
rank, then named awards in the order of their definitions, each project with its badges, summary and
themes. A project that holds several is shown once, under its best place. Each project appears once on the
page, so the list below leaves out the hero's. With no awards recorded the hero is not rendered, and the
page ships before the judging and fills in after it.

**A badge is a file for one repository, and the refresh checks who embeds it.** The build writes
`/badges/<award id>/<owner>/<repo>.svg`, `.compact.svg` and `.json` (a shields.io endpoint) for each award a shown
project holds, lowercase, with the award id as the first segment, which is reserved for awards. Cached
for an hour and open to any origin (`_headers`). The address names its repository, so a README that
embeds a badge can be checked: the refresh scans each README it reads, before images are stripped,
records the badge addresses found, and reports a claim whose repository is not the embedding one or
whose award it does not hold. It only reports, in the run summary and as a warning; a person decides,
since a showcase may quote a badge honestly. It also warns of an award held by a project that is no
longer shown. A lookalike static image cannot be seen, so the page is the authority and a badge links
to it. An allowlist for false positives waits for the first one.

The image is drawn as the Cypher pattern `(Relate Hackathon 2026)-->(1st place)`: the event's node
carrying the Relate glyph for the word, a short edge, and the award's node in its tone, holding the
award's emoji on a white disc and its words. The compact form is the same pattern with both nodes round
and holding only their marks, the glyph and the emoji, so it needs no words and fits a named award as
well as a place; the words stay in the image's title and `aria-label`. The emoji are Twemoji artwork
(CC-BY 4.0), inlined as paths so they look the same on every platform, and credited in each file and in
the page's footer. The names follow one convention: an award's title is what the badge says after the
arrow, a short noun phrase in sentence case with no event name, "&" or rating word; its id is the
event's id and a kebab-case form of the title. A ranked place shows a medal, a named award its own mark.
Colours follow `prefers-color-scheme`.

**The first event's awards** are First, Second and Third place; Community choice (the projects with the
most votes, listed alphabetically); and Honorable mention, one award for each heading the judges grouped
the mentions under, so a project holds one badge that reads "Honorable mention" and the page reads its
heading from the award. The hero is therefore a mini landing page: the places, each in full, then a
section for every other named award, then the complete list without them.

**The landing page is a template, not a page of the event.** A stage (kicker, title, one sentence, counts
that are read from the data, two calls to action, a mascot) opens it, and sections of cards follow in one
of three layouts: the podium for ranked places, a sideways rail for a handful, a grid for many. A card is
the App Store's Today card: a tinted field with a label, the project's name and a line about it, and a foot
with its facts and a button. The template draws a small data model (`src/lib/landing.ts`) and knows nothing
of awards; an event fills it from its awards, and a theme page (ADR-0086) fills it from its featured,
most active and most starred projects. Tints are the site's own colour tokens mixed into the surface, and
motion is off for a visitor who asks for less. The stage itself (a landing page's hero, and the Spotlight
on `/projects/`) is filled with the campaign green of ADR-0065 and re-scopes the colour tokens to the
pair that reads on it, so it looks the same in Day and Night; those tokens therefore outlast the banner.

## Alternatives considered

- **A badge as a list of strings on the project.** The least to store. Rejected: nothing validates a
  name, there is no title or order to draw from, and the winners of an event cannot be read as a set.
- **Winners written into the page's code.** No new data. Rejected: a winner is a fact about a project that
  every list should show, it cannot be applied by the CLI or replayed after a collision, and a code change
  per award is a worse fit than a command.
- **The event as a theme or a kind.** Reuses an existing axis. Rejected: ADR-0076 keeps a theme to what a
  project is for, and an event says nothing about what a project is or does.
- **Freeze membership at the deadline.** A stable list. Rejected: it needs a second mechanism to
  snapshot, and the topic with `exclude` already gives a person the last word.
- **A separate site for the event.** Free design. Rejected: it duplicates the list, filters and refresh
  this page already has, and the winners' badges would not show in the catalogue.

## Consequences

- A category definition gains `topics` and a `listed` flag, and the ranked queries gain a topic scope. A
  category page ships unlinked and unindexed (`listed: false`) and is linked from the landing page and
  the sitemap when a person turns the flag on.
- The graph gains `Award` nodes and `AWARDED` edges, three query files for the verbs (ADR-0078), and
  checks that the refresh leaves an award on a project that falls out of the search.
- The template's components and styles live in `src/components/landing/` and `src/styles/landing.css`;
  a category opens as a landing page when it has words for it (`landing`) or awards.
- A test holds that a ranked place is not given twice, that the hero shows each winner once, in order,
  and that the list below omits them.
- Winners are recorded after judging in a small pull request by the maintainers; no data waits on code.
- Still open: whether a category other than an event shows a hero (a theme page will, ADR-0086), and how a past event
  appears on the landing page once it is over.
