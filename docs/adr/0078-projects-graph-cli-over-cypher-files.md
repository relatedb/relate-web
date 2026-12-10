# ADR-0078: The projects graph is edited through a project-local CLI over parameterized `.cypher` files

Status: Proposed

Date: 2026-12-10

## Context

The projects graph (ADR-0076) is the one source of truth for `/projects/`: a relate directory store,
`src/data/projects.relate`, whose `graph.json` snapshot is committed whole. Two writers change it
today. The daily refresh rewrites what GitHub owns (stars, pushes, descriptions, topics) and the
review model adds verdicts, summaries and themes. A person changes the rest, and does it by pasting
raw Cypher into `relate query`; the refresh pull request even carries the statement to paste.

That works for one `SET p.hidden = true`. It does not for what is coming: projects added on purpose
rather than found by the topic search, hand-set themes, a kind for each entry, and a page that is
becoming the landing page of a catalogue. Those are create, read, update and delete operations on a
collection, and today each one is either a hand-written statement or Cypher buried in TypeScript.
The same statements also run in three places (the page build, the refresh, the tests), and an agent
or a contributor cannot run any of them without reading `projects-store.ts` first.

Constraints. `graph.json` is a single line, so git cannot merge two edits to it. The refresh owns
some fields and a person owns others, and a human edit must not be overwritten the next morning.
The page build runs from a bundled copy, so a query file cannot be found relative to the module. The
relate CLI takes `--param` and a script on stdin, and mounts extensions only from a per-user
directory, never from a cloned repository. The Node binding the page, refresh and tests use runs
one statement per call, where the CLI also takes a `;`-separated list. Cypher comments are `//` and
`/* */`; `--` and `#` are syntax errors, and a file of only comments is an empty query.

## Decision

**The graph's queries are `.cypher` files in one directory, `src/lib/projects-queries/`, one statement
per file.** Each starts with a `//` header, in a small grammar of our own: no Cypher doc-comment
convention exists to adopt, so it follows the annotated query files of SQL tools. The first line is
`// name: <file name> :read` or `:write`. Free prose lines follow, as the description. Then one
`// @param <name> <type> <description>` for each parameter the statement uses, and for a read one
`// @returns <column> <type> <description>` for each column it returns. The mode maps onto the read-only hint of
relate's own MCP tool annotations, and the parameters onto a tool's input schema, so a verb can later be
offered as a tool without translation. Cypher inside TypeScript is removed: the page, the refresh,
the tests and the CLI all load the same files, found from the working directory as the store is. A file
runs as it stands under `relate query --database src/data/projects.relate --param name=value <
file.cypher`, so nothing about the graph depends on this repository's code to be read or tried. An
operation that needs several statements (replacing a project's edges after updating it) is an ordered
list of files, named by the verb or the refresh that runs it, and the loader runs the list in one
transaction. A file never holds two statements, so no loader has to split text on `;`.

**A thin CLI, `npm run projects -- <verb>`, is the write path for people.** A verb maps to one query
file, validates its arguments against the header, opens the store, runs the file and prints rows. It
holds no Cypher of its own. It adds only what a file cannot: argument parsing, the GitHub lookup for
a new entry, and the rules below.

**The verbs start with the classic four and are an open set.** `add` creates a project (idempotent: a
merge on `fullName`), `list` and `show` read, `set` updates the fields a person owns, and `remove`
deletes. `set` is deliberately general; more particular verbs sit on top of it where an operation has
a meaning of its own, such as `exclude` and `include` (below) or a verb that pins a project's themes. A new verb is one more query file with its header and, when it needs
one, a line of argument handling; no verb is privileged, and the general ones stay available beside
the particular ones. A discovered project is owned by the refresh: `set` refuses its refresh-owned
fields, and `remove` on one excludes it instead, because the next refresh would bring a deleted one
back. Only a project added by hand can be deleted outright.

**`add` makes a project `curated`, and `set` takes only what a person owns.** `add <owner/name> --kind <kind>`
reads the repository from GitHub and lists it at once, with `override` set so the review never hides it; the
refresh unlists what its search no longer finds, but not a curated project, and `remove` deletes only that
source (ADR-0079 names the sources, kinds and pairs).
`set` takes a summary, a description (a curated project's own; a discovered one's belongs to GitHub) and
themes, which it pins with `themeOverride` so the review leaves them alone. It names the refresh-owned
fields when it refuses one. `list` and `show` read the flags and the edges; they never write.

**`exclude <fullName>` is a person's decision to keep a repository out, and the refresh never
overrides it.** It merges the project, a stub holding only `fullName` when it was never discovered,
and sets `excluded`, with the reason from `--reason` kept as `excludedReason`; `include` clears both.
It is not `hidden`, which is the review's verdict on a project's content and may change with it. The
refresh does not fetch, read, review or list an excluded repository, which is also what stops the next
discovery from adding it back, and the stored reason is the committed record of why it is absent.
Hiding by hand is replaced by it: there are no `hide` or `unhide` verbs. The first use is
`relatedb/.github`, the organization's profile repository.

**Every change to the store goes through the engine, never by editing `graph.json`.** The refresh and
the CLI are the only writers. A command is idempotent, so a pull request that collides with a refresh
on `graph.json` is resolved by taking the base branch's file and running the command again.

## Alternatives considered

- **Keep the Cypher inside TypeScript.** One language, typed results, nothing to load. Rejected: the
  statements cannot be run or read without the code, they are duplicated across the page, refresh and
  tests, and an agent editing the store writes ad hoc Cypher instead.
- **Query files and no CLI: `relate query` is the interface.** The least to build. Rejected as the
  main path: nothing enforces which fields a person may change, a soft delete is a convention, and a
  new entry needs a GitHub lookup. Kept as the escape hatch the files already provide.
- **A relate command extension, `relate run projects`.** The native way to give a graph its own verbs,
  and a good test of the extension mechanism. Rejected for now: an extension installs per user, by
  design never from a cloned repository, so every contributor would run an install step first, and the
  page build and tests would still need their own loader. Revisit once the verbs are stable.
- **A hand-written manifest for the curated entries, merged in at refresh.** Avoids edits colliding on
  `graph.json`. Rejected: it makes two sources of truth for one list, and the point is that the store
  is the single record the page, the refresh and the CLI all read.

## Consequences

- Cypher moves out of `projects-store.ts` into the directory in the same change; the store module keeps
  connection handling and the order of statements, and `src/lib/projects-queries.ts` loads the files and
  runs a list of them in one transaction.
- A test runs every query file against a fixture store, so a header that disagrees with its
  parameters, a write marked read, a column that is not in its `@returns`, a second statement in a file,
  or a file with no statement fails CI.
- Edits to the graph made by hand wait on the refresh: a person's pull request is rebased by re-running
  its commands. The daily refresh and a hand edit never merge textually.
- The raw statement in the refresh pull request body and in `AGENTS.md` is replaced by a CLI verb.
- New verbs and fields do not need a new record: they are added as query files, and a later ADR on the
  expanded projects plan (curated entries, categories, kinds) builds on this set the same way.
