---
title: Relate 1.5.0
subtitle: A one-pass import from CSV and Parquet, lighter vectors, and a store that carries its own config
description: relate import builds a store from CSV or Parquet in one pass, vector workloads use less memory and answer faster, a relate.yaml declares a store's preview features, and READ sessions refuse writes.
date: 2026-12-01
tags: [release, rust, python, go]
draft: false
---

More data in, less memory held, and a store that says what it admits.

## `relate import` builds a store in one pass

A new command builds a store from CSV or Parquet files. It reads neo4j-admin-style headers, resolves ids across files, detects the delimiter and the column types, and finishes with a clean store you can write to right away. Node files go in with `--nodes Label=file` and relationship files with `--relationships TYPE=file`. The 78-million-node Stack Overflow dump loads in about seven minutes.

Parquet columns keep their types, so dates and timestamps arrive as `date`, `localdatetime` and `datetime` values. Plain column names map through an inline or two-row mapping, and presigned S3 URLs are read (the native `s3` scheme is not). A quoted header such as `emb:vector{coordinateType:float,dimensions:768}` turns `;`-separated CSV coordinates or a Parquet list into `VECTOR` values. No index is created for them, so run `CREATE VECTOR INDEX` afterwards.

## Vectors cost less

Coordinates are now stored packed per family. A store of ten thousand 384-dimension vectors uses about 45% less memory, vector `SEARCH` answers about 2× faster, and bulk loads run about 3× faster. Answers, scores and orderings are unchanged.

## A store carries its own config

A `relate.yaml` at the store root declares the preview features its clients admit. It works for a directory, a markdown vault, or inside a `.rl` bundle. Every open combines it with the environment variable and a new typed opt-in: `--preview` on `relate query` and `relate serve`, `preview=` in Python, and a `preview` parameter in wasm. `SHOW SETTINGS` names the source behind every enabled row, and `relate clone` carries the file into the clone.

A few details around it:

- A `relate.yaml` beside a `.rl` bundle is validated and stored in-band at the next writable open. An empty one clears the bundle's config, and a read-only open leaves the file for the next writable one.
- `markdown.ontology` in `relate.yaml` relocates a vault's committed ontology file, and a JSON Schema for the config file ships for editor validation.
- A vault's committed ontology file installs the queryable ontology document only when some source enables the `ontology` preview feature. Its key bindings, link vocabulary, graph type and indexes still apply on every open.

## Read sessions mean read

The Bolt server used to ignore the READ access mode, so writes committed inside read sessions. A write under a READ session is now refused before anything is written, with `Neo.ClientError.Statement.AccessMode`, as Neo4j does. Reads are unchanged. The embedded Rust API gains `Connection::set_access_mode` to arm the same refusal.

## Also in this release

- Breaking for Go: `relate.Vector` is replaced by `relate.IntVector` and `relate.FloatVector`, one type per coordinate family. A nil coordinate slice binds a zero-dimension vector.
- Python threads no longer stall while a store opens, checkpoints or closes, because the binding releases the GIL around those calls. That removes pauses of roughly 0.4 s on a store of tens of thousands of nodes. Points are hashable, and `Relationship` supports `in` over its properties like `Node` does.
- A labelled expansion with inline equality filters no longer rebuilds its equality bucket for every input row: up to 37× faster on a 10,000-row bucket, with the same answers.
- `LOAD CSV` gains `linenumber()` and `file()`, and reads http and https URLs when the run is given `--load-csv-remote`, which is off by default.
- `MERGE` applies every repeated `ON CREATE SET` and `ON MATCH SET` clause in written order. Earlier clauses of a repeated kind used to be dropped.
- A `CALL { … }` body or `WHEN` arm that ends in a nested `CALL` or a procedure call passes each outer row through once, as Neo4j does, instead of dropping or duplicating rows.
- A scalar on the right of `IN` answers as a one-element list: `x IN 7` is `x IN [7]`.
- `relate push` now succeeds against Neo4j and Aura with datetime values, `VECTOR` properties of every coordinate kind, and ±∞ floats. `relate push --query` fails with a shape error when a returned variable holds a scalar, instead of dropping it.
- `EXPLAIN` and `PROFILE` tag each `EstimatedRows` number with where it came from: `measured`, `sampled`, `statistic` or `defaulted`. `PROFILE` of a vector `SEARCH` reports which path answered it.
- Agent-mode error hints carry a prefilled feedback command, and `relate agent-feedback` is gated by the feedback grant alone, saying in plain language whether each report went out.
- `SHOW DATABASES` reports the bound Bolt or HTTP listener in its `address` column, and null on an embedded store.
- The extension installer's `--from` flag accepts a URL, including a GitHub blob or tree page pasted from the browser.
- Store directories carry `.relate.lock` and `.relate.writer` ownership markers. An older store is adopted in place at its first writable open.
- License notices now read `Copyright 2026 Neo4j, Inc.` in every shipped copy.

Every change is in the [v1.5.0 release notes](https://github.com/relatedb/relate/releases/tag/v1.5.0).

Relatedly,\
Archie & The Chords
