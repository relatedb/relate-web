---
title: Relate 1.7.0
subtitle: Stores that open from their bytes, folders of files as live graphs, and less memory held
description: A .rl bundle's bytes open as a read-only view or clone into a new store on every surface, folder codecs turn a folder of files into a writable graph, and vector search, values and generator chains cost less.
date: 2026-12-15
tags: [release, rust, python, javascript, java, go, dotnet, swift, c]
draft: false
---

A store can now come from a byte buffer or a folder of plain files, and it holds less while it's open.

## Open a store from its bytes

The bytes of a `.rl` bundle open as an ephemeral, read-only view: no temp file, no lock, and nothing written to the source. The same bytes can also clone into a new writable store. Both work on every surface: Rust, Python, Go, Java, JavaScript, Swift, .NET, the C ABI and the browser package.

```python
data = open("snapshot.rl", "rb").read()
view = relate.Database.open_bytes(data)            # read-only view of the bytes
relate.Database.clone_from_bytes(data, "copy.rl")  # a writable store: relate.connect("copy.rl")
```

## A folder of files is a live store

Folder codec extensions let an installed package open a folder of foreign files as a writable graph. The first-party structured codec maps CSV, line files (`.env`, `CODEOWNERS`), JSON and YAML folders through the data source mappings in the store's ontology. Writes go back as minimal edits: one cell, or one appended or removed row, and the rows you didn't touch stay byte-identical.

A folder store records its codec in `relate.yaml` (`folder.codec`), refuses an open that asks for a different one, and reopens or serves with the recorded codec and no flag. Codecs run isolated, in their own process group with an allowlisted environment. Markdown vaults now run through the same folder-codec host.

## Heads-up: a few source-breaking changes

Nothing here loses data, but some code needs to recompile or will fail where it used to run:

- Rust: `Node` and `Relationship` expose labels, type and properties through accessors instead of public fields, the plan metric types are no longer `Copy`, and two orphaned methods are gone.
- The `coll-zip` and `chronological-comparisons` preview names have graduated, so an open that names either fails as an unknown feature. Remove the name: the functions and operators run with no opt-in now.
- The `SIMPLE` path mode needs the `simple-path-mode` opt-in, and the `system_ontologies` namespace is hidden for good, with its client constants removed.

With no preview named, both graduated features answer:

```bash
relate -d :memory: --mode table "RETURN date('2026-12-15') IS BEFORE date('2026-12-24') AS before, coll.zip([1,2],['a','b']) AS zipped"
```
```
+--------+----------------------+
| before | zipped               |
+--------+----------------------+
| true   | [[1, "a"], [2, "b"]] |
+--------+----------------------+
```

## Faster, and lighter on memory

- Filtered vector search pre-filters candidates before scoring: about 35 to 80× faster at 1% and 0.1% selectivity, and about 28 to 106× on the default binary companion, with the same results.
- The engine's value representation is 32 bytes. A 5.4M-node store holds 9.0 GB steady after open, down from 10.8 GB.
- Generator chains stream their rows. `UNWIND`, `LOAD CSV` and `CALL` shapes that peaked at 236 to 451 MB now peak around 20 MB.
- Full-text queries rank through one streaming merge of posting lists, so warm top-10 queries run several times faster at a million documents.

## Also in this release

- Every client can end a running statement from another thread, from Rust's `Connection::cancel_handle()` to `Connection.cancel()` in Python and JavaScript and a shared-memory flag in the browser package.
- A writable connection can run one statement or transaction read-only, such as `execute(query, params, read_only=True)` in Python.
- Opens decide creation explicitly: `MustExist` fails with a typed `StoreNotFound` instead of creating an empty store, and `MustNotExist` lets exactly one of several concurrent first opens win.
- Statement errors end with `(line, column (offset))`, the CLI prints the source line with a caret, and clients expose the position as structured line, column and offset.
- Agent runs of the query CLI stop at 64 KiB of rendered rows beside the 100-row cap, marked in-band, and MCP cypher tool results have the same cap. `--max-rows 0` lifts both on the CLI.
- An ontology document can declare a tool catalog, and `relate serve --mcp` exposes those tools under the `ontology-tools` preview.
- Safe mode refuses an unfiltered whole-store `MATCH (n)` feeding a `DELETE`, `DETACH DELETE`, `SET` or `REMOVE` of `n`.
- `relate import` reads zstd-, gzip- and lz4-compressed Parquet files.
- Full-text queries support Lucene grouping parentheses, field groups and `+`, `-` and `!` clause modifiers.
- `db.stats.retrieve('GRAPH COUNTS')` serves live entity counts in one call, and `CALL db.checkpoint()` runs.
- Hybrid search (`COMBINE … USING WRRF`) is back behind the `hybrid-search` preview.
- `relate serve --load SOURCE` opens in memory when `--database` is omitted.
- A writable open of a store from an older release leaves it untouched until the first publishing checkpoint, so a read keeps it byte-identical.
- The Linux and arm64 CLI and the Linux C library run on glibc 2.34 systems, including Amazon Linux 2023 and RHEL 9.
- The browser bundle is built for speed: scans run about twice as fast, and the bundle is about 15 MB raw and 3.3 MB brotli, up from 9.5 MB and 2.4 MB.

Every change is in the [v1.7.0 release notes](https://github.com/relatedb/relate/releases/tag/v1.7.0).

Relatedly,\
Archie & The Chords
