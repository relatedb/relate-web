# ADR-0085: Every listed project has a page, and GitHub is one click from every place it is named

Status: Proposed

Date: 2026-12-17

## Context

`/projects/` and its category pages (ADR-0079, ADR-0080) send a visitor straight to a repository: a
project's name is a link to GitHub. It leaves nowhere to say more about
a project that earned it (an award, a place in a theme, the projects like it), nowhere to share that is
ours rather than GitHub's, and no address for a winner's badge to point at. The landing template
(ADR-0080) draws cards that could lead to such a page.

The star is the thing we ask for ("show some love by sprinkling GitHub Stars"), and it can only be given
on GitHub. A page that stands between a visitor and the repository costs that star. The store holds
metadata only (description, a one-sentence summary, themes, kind, topics, language, dates, awards), never
a README, so a page built from it copies no author's text beyond what the list already shows.

## Decision

**Every listed, not hidden project has a page at `/projects/@<owner>/<repo>/`**, lowercase as the badge
addresses are (a static host's paths are case-sensitive), shown with the repository's own spelling. It is
built from the store with the site, and uses the landing template (ADR-0080): a stage, then sections of
cards. A project that is hidden or excluded has none.

**An owner is always written with its `@`, and has a page too: `/projects/@<owner>/`**, which lists the
projects that owner has listed, in the same template, with the GitHub mark to the account. A GitHub login
cannot contain `@`, so no owner can take the address of a theme (ADR-0086), an event or any other page of
ours, whatever it is called; the pages we name never begin with it, which a test holds. The convention is
the one package registries use for a scope (`@scope/package`). The cost is that `/projects/<owner>/<repo>/`
without the `@` is not an address. A project page and an owner page carry a breadcrumb
(Projects, the owner, the project) whose steps are links.

**The page is made of data, in this order:** the stage (owner above, repository as the subhead, the
project's own name as the title, the description or the review's sentence, then the awards it holds as badges
and the theme it is filed under, then stars, language and last push); a section of the places it sends a
reader (below); and a line saying the page is generated, the project is its author's, and an issue can
report it. The badges and the theme are not sections of the page: a project wears the same badge, name,
repository, description, theme and GitHub mark in a row of the long list, on a card and on its stage.

**Our own facts about a project** are properties of the project in the graph, beside GitHub's, and nothing
refreshes them: `devpostUrl`, `videoUrl` and `links` (where to try it) come from an event's Devpost export
(`npm run projects -- devpost <export.csv>`, which reads the public columns only and adds an entry whose
repository is not stored as a curated app), and `publications`, a list of addresses of anything linkable
to read (a blog post, a paper), is set by hand (`set <owner/name> publications=<url>,<url>`). The page's
section lists the video first (with the YouTube mark when it is one), then the places to try it, the
publications and the Devpost entry. An event's category also admits any project with a Devpost page,
whatever its tags and dates.

**GitHub is never more than one click.** The stage carries the GitHub mark in its top-right corner,
before anything else on the page, and the same link closes the page. The page has no interstitial, no sign-in and no script
needed to reach it. Wherever a project is named, its name goes to its page and the GitHub mark beside it goes to the
repository:

- In a list (`/projects/`, the full list of a category) the name goes to our page, and a GitHub mark at
  the end of the row's facts goes to the repository.
- On a card (a hero's podium, rail or grid; featured projects) the card goes to our page, and its foot
  has a GitHub button.
- A badge in a README points at the project's page, where the award is explained.

**Only some pages are indexed.** A page is indexable and in the sitemap when the project is official,
curated, an entry of an event (it has its Devpost page), holds an award or is featured; the rest are `noindex` and in no sitemap, reachable by link.
A thin page for each of several hundred repositories would be search noise, and a page of ours should
not outrank the repository for its own name.

## Alternatives considered

- **No pages: link only to GitHub.** Nothing new to build. Rejected: awards and a
  shareable address have no home.
- **The name goes to GitHub in the long list, and a "Page" link to ours.** Fastest to the star. Rejected:
  one name that leads two places by context is confusing, and a text link for the page reads as an
  afterthought; the mark is a recognisable way to the repository from anywhere.
- **Pages only for winners.** Least to build. Rejected: a theme page (ADR-0086) features projects that
  hold no award, and a rule by data is the same code.
- **Show the README on the page.** The richest page. Rejected: it copies the author's text, needs the
  store to keep it, and sends readers away from the repository that has the live version.
- **Index every page.** The most surface. Rejected for the noise above; it is a flag to turn on later.

## Consequences

- A route `/projects/@[owner]/[repo]` is built for each listed project (the store has several hundred);
  build time grows with it and is watched.
- The page needs no new data: `summary`, `themes`, `kind` and `awards` exist.
- A person can remove a page with the existing exclude. The page's own link to report it is an issue.
- The badge address and its Markdown change to the project's page once this lands (ADR-0080 amended).
- The official blog post about an event is added to each entry's `publications` when it is out; the list
  is a property, so a later post is one more address.
- **No "Projects like this".** A rail of projects that share a theme was drawn at first and taken out: it reads
  as a shopping comparison, which the site does not want. A **"Pairs well with"** section (projects that
  work together, not projects that resemble each other) is the intent, and it is deferred: it needs a
  different signal than a shared theme, and nothing is built for it yet.
- Still open: whether a project's author can ask for their page to be indexed, a graph of a project's
  neighbours on the page (the site's own engine can draw it), and whether the long list sends fewer
  visitors to GitHub now that its names lead to our pages.
