# ADR-0085: Themes get pages of their own and one-word names

Status: Proposed

Date: 2026-12-17

## Context

`/projects/` lists about 570 projects, each filed under at most two of 15 purpose themes (ADR-0076). The
themes are only chips and a filter. ADR-0079 gave the catalogue categories with pages of their own, and
named the next question as open: which categories follow Developer tools. ADR-0080 then gave an event a
page that opens with a hero and continues into the full list. A theme is the natural next page of that
shape: what projects do for people, with the best of them shown first.

Seven of the 15 labels are two things joined by "&" or a comma ("Agent memory & context", "Law,
compliance & regulation"), and the longest run to four words. They are long on a chip, long in a
heading, and long in a URL, and "this & that" makes a project's place in the list a matter of which half
it is. A short name is also what a person says aloud.

Counts today: Software engineering 203, Agent memory 139, Supply chain 96, Security 87, Law and compliance
84, Agent safety 84, Everyday life 82, Business 75, Research 69, Team knowledge 65, Health 57, Media 45,
Public services 43, Education 35, Graph tools 10.

## Decision

**Each theme has a page, `/projects/<theme>/`, in the shape of an event's page (ADR-0080).** It is a
category (ADR-0079) that takes one theme, rendered by the same list with its filters scoped to it. It
opens with a hero, which is a small landing page of its own: a sentence on what the theme is for, a few
featured projects (curated by a person, by `set` on the project, never chosen by the refresh), the
most active recently, and the most starred. The complete list follows without the hero's. A theme page
ships unlisted and unindexed until a person turns it on, as an event page does, and `/projects/` links
the listed ones. Developer tools (ADR-0079) stays a category above the themes and is not itself a theme.

**A theme's label is one word, two at most, and a noun.** No "&", no "and", no comma. The id is
unchanged, so nothing stored is relabelled and no relabelling run is needed; only the label, the
review's prompt, and the docs that quote a label change. A label names what the projects are about and
not a technology (ADR-0076). The proposed names:

| Id | Today | Proposed |
|---|---|---|
| `software` | Software engineering | Code |
| `agent-memory` | Agent memory & context | Memory |
| `agent-safety` | Agent safety & control | Guardrails |
| `security` | Security & fraud | Security |
| `compliance` | Law, compliance & regulation | Compliance |
| `research` | Research & science | Research |
| `health` | Health & medicine | Health |
| `business` | Business & finance | Business |
| `operations` | Supply chain & operations | Operations |
| `team-knowledge` | Team knowledge & decisions | Teams |
| `education` | Education & study | Learning |
| `media` | Media, culture & games | Culture |
| `civic` | Public services & environment | Civic |
| `everyday` | Everyday life & travel | Life |
| `graph-tools` | Graph & data tools | Graphs |

The old, longer wording stays as each theme's `hint` for the review, so the model still knows what
belongs, and the page's sentence says it to a reader.

## Alternatives considered

- **Keep the labels, shorten only the URL.** The least change. Rejected: the chip and heading are the
  long part, and the names are the thing people see.
- **Split the large themes first.** Code (203) and Memory (139) are big. Rejected for now: a page that
  opens with featured and most-active projects copes with size better than another taxonomy would, and a
  split can follow the first pages when the lists are seen.
- **Make themes a kind of category stored in the graph.** Rejected, as in ADR-0079: grouping is layout,
  not fact, and regrouping must not need a relabelling run.

## Consequences

- `THEMES` in `src/lib/projects.ts` changes its labels; a test holds that none contains "&", "," or
  " and ". The review prompt and the pages that name a theme use the new words.
- The category definition gains a theme-only form, and a few lines of copy for each theme.
- Featured projects need a field on the project, set by the CLI beside `set`, and written only by a
  person.
- A project with two themes appears on both pages. Each project is still once on a page.
- Still open: which themes ship first, whether a theme page may also scope by kind, and whether a theme
  of 10 projects (Graphs) warrants a page of its own or is folded into Developer tools.
