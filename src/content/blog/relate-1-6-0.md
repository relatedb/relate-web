---
title: Relate 1.6.0
subtitle: The Java client on Android, statements you can classify without running, and smaller vector stores
description: Relate's Java client ships as an Android AAR, relate query --classify reports what a statement would do without running it, and vector stores take less space on disk and in memory.
date: 2026-12-08
tags: [release, rust, python, javascript, java]
draft: false
---

Relate goes to Android, and you can ask a statement what it would do before you run it.

## The Java client runs on Android

`ai.relatedb:relate-android` is an AAR on Maven Central, published with every release. It carries 64-bit `arm64-v8a` and `x86_64` natives, 16 KB page aligned, for API 26 and later, and it exposes the same embedded API as the desktop jar.

```
implementation 'ai.relatedb:relate-android:1.6.0'
```

## Ask what a statement would do, without running it

`relate query --classify` plans a statement exactly as sent, with its parameters bound, and executes nothing. It reports the query type derived from the plan, the plan tree and the plan-time notifications, rendered like an `EXPLAIN` run. A `PROFILE`-prefixed write classifies as the write, and the graph stays untouched.

Every client surface has the same entry point: Python, JavaScript, Java, Go, Swift, .NET, the WASM bundle and the C ABI.

## Vector stores shrank

Vectors are now stored as packed buffers instead of one JSON number per coordinate. For a store of 10,000 FLOAT32 vectors of 384 dimensions, the checkpoint goes from 63 MB to 21 MB, and the peak while opening drops from 306 to 82 MiB over Parquet and from 441 to 54 MiB over JSON.

Search got leaner too:

- The packed f32 search matrix is gone: about 404 MiB less resident memory at 100,000 vectors of 1024 dimensions, with exact scans staying within about 1.4× of its speed.
- BINARY-quantized indexes, the DDL default, are served by the binary companion automatically. Scores are exact, and recall@10 measured 1.000 on real embedding sets. On unstructured data, the expansion factor trades recall for scan work, with a floor of 24.
- A vector stored without a declared coordinate type now defaults to FLOAT16. FLOAT16 and BFLOAT16 take two bytes per coordinate in memory and on disk, and a declared type is never narrowed.

## Shortest paths filter as they search

A relationship predicate, `-[r:R WHERE …]->`, or a relationship property map now applies inside the shortest-path search instead of after every trail is enumerated. On a 300-node braided chain with a 200-hop bound, a predicate that skips nothing went from no answer in 43.5 s to about a millisecond. A cut that leaves no route is proven by exhaustion. Unbound, open and repeated-end `SHORTEST` selectors run on the same engine.

## Also in this release

- `relate import --graph-type` derives a graph type from the import's headers: the id column becomes the key, the other properties are typed and optional, and each relationship type gets a pattern. The store then refuses a mistyped value or a duplicate key.
- `--load-csv-max-bytes` (and `RELATE_LOAD_CSV_MAX_BYTES`) raises the per-file `LOAD CSV` cap from its 8 MiB default up to 64 MiB.
- `relate push` writes to Neo4j 2026.04 again, and `relate pull` from Neo4j 5.x copies node and relationship uniqueness constraints instead of skipping them.
- Uniqueness and key constraints fire at each write, not only over the statement's final state. Property-existence constraints in an explicit transaction are checked at commit.
- Regular expressions follow the Java dialect: lookaround, backreferences, `\R` and `\Q…\E` are accepted, and `\w`, `\s`, `\d` and POSIX bracket classes are ASCII. A pattern that relied on Unicode-wide classes now spells `\p{L}`.
- Relationship patterns accept the openCypher Unicode dash and arrowhead spellings, mixed freely with ASCII. Arithmetic minus stays ASCII.
- Temporal parsing, zoned datetimes, duration arithmetic and compile-time type checks now answer and refuse as the reference engine does.
- Text search queries take exact phrase terms such as `"multi word"`, and a backslash escapes every Lucene query-syntax character.
- `reduce()` no longer copies its accumulator per step: a 100k-element list carried through 10,000 steps drops from 3.3 s to 20 ms. Small maps of up to 16 entries cost less memory, and `UNWIND range(1, 6000000)` pipelines that hit the 256 MB single-value cap now answer.
- A UUID keeps its type across every surface: stored UUIDs compare equal to Python `uuid.UUID` parameters, and every client reads its natural UUID type.
- WASM gains explicit transactions (`begin()`, `commit()`, `rollback()`), `setStatementTimeout(ms)` and a per-call `{ readOnly: true }` option. Deep variable-length traversals no longer overflow the stack.
- The Node client's `Database#close()` and `Connection#close()` release their handles. Python gains `Connection.memory_usage()`, and Rust gains `Connection::commit_cancellable`.
- Read-only and ephemeral opens load a plain folder of markdown into memory with no writes to the source directory.
- MCP `write_cypher` returns the rows of a statement ending in `RETURN` beside its counters.
- Every Linux artifact honors the documented glibc 2.35 floor again, so the Node client and the arm64 CLI load on Debian 12 and Ubuntu 22.04.

Every change is in the [v1.6.0 release notes](https://github.com/relatedb/relate/releases/tag/v1.6.0).

Relatedly,\
Archie & The Chords
