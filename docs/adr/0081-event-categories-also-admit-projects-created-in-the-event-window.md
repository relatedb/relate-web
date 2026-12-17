# ADR-0081: Event categories also admit projects created in the event's window

Status: Proposed

Date: 2026-12-10

> Amended by ADR-0085: an event's category now holds the projects recorded as taking part in it (a `PARTICIPATED_IN` edge); the topic and the creation window below no longer admit a project.

## Context

ADR-0080 selects an event's members by topic: a project belongs to `/projects/hackathon-26/` when it
carries `relate-neo4j-hackathon` or one of two spellings people type instead. A topic is something a
participant remembers to add. A project built during the month-long event can be missing it, and then
the page leaves out an entry that the event's own dates show it to be.

## Decision

**A category may also take the community projects created within a window of days.** The category
definition in code gains an optional `created: { from, to }` (UTC days, both ends included), and a
project belongs when it carries one of the topics or was created in the window. The hackathon takes
11 November to 12 December 2026. The window needs the repository's creation time, so the refresh
now stores `createdAt`, from the same GitHub search response, and the ranked queries return it.

The window widens membership only among what the catalogue already lists: a project still carries
`relate` to be found by the refresh, is screened like any other, and an `exclude` or a hide still
removes it. The official `relatedb` repositories stay under their own tab. A project with no stored
creation time (not yet refreshed since this change) is admitted by its topics alone.

## Alternatives considered

- **List by `pushedAt`.** Rejected: a push date moves with every commit, so an old project updated during the event would join and a new one that went quiet would leave.
- **Only topics, with a reminder to participants to tag.** Rejected: it leaves out entries that do not read the instructions, and the dates already say who took part.
- **Search GitHub for everything created in the window, tagged or not.** Rejected: it lifts the `relate` requirement of ADR-0076 and floods the review with repositories that have nothing to do with the project.

## Consequences

- Entries that took part but did not tag appear on the page; some stray repositories created in the window will also appear and are removed with `exclude`.
- The store gains a `createdAt` on every project. Existing ones get it at the next daily refresh; until then the page lists what it did before.
- A category with a window is closed by its dates: the window does not move, so a later event defines its own.
