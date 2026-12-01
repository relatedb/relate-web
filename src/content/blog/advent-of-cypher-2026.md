---
title: Advent of Cypher
subtitle: Pierre Halftermeyer solves Advent of Code in pure Cypher, and this year the engine runs in your browser tab
description: Advent of Cypher solves every Advent of Code 2026 puzzle in Cypher only, on Relate, in the terminal, in Python and in the browser through WebAssembly.
date: 2026-12-01
tags: [community, web]
image: /blog/advent-of-cypher-2026.jpg
card: /blog/advent-of-cypher-2026-card.jpg
imageAlt: A clay advent calendar of colourful drawers, the Advent of Cypher banner across the top, with Archie peeking out of the drawers among snowmen, a reindeer and a gingerbread house.
draft: false
---

Today is December 1st, so the first puzzle of [Advent of Code 2026](https://adventofcode.com/2026/day/1) is out. It is also the first post in the "Built with Relate" series featuring community projects, and this one is a good place to start: [Advent of Cypher](https://halftermeyer.github.io/AoC-2026/), Pierre Halftermeyer's quest to solve every puzzle in Cypher and nothing else.

## Advent of ~Code~ Cypher

> Advent of Code is an Advent calendar of small programming puzzles for a variety of skill levels that can be solved in any programming language you like.
> 
> -- Eric Wastl, creator of Advent of Code

Any language? Then Cypher it will be! The host code reads the puzzle input and passes it in as the parameter `$data`; everything that follows is a query. No Python or JavaScript logic gets to sneak into the solution.

The [2026 repository](https://github.com/halftermeyer/AoC-2026) runs on Relate v1.4.0, so there is no server to start. The same `.cypher` files run in the terminal, in Python and in the browser, where Relate is the WebAssembly build.

## Day 1 in two queries

The Day 1 puzzle, called "Dusty Shed", hands you a list of container IDs. Part 1 asks for the three most common IDs, multiplied together. Part 2 asks for the three least common. Both are a count, a sort and a fold, which is what Cypher's `WITH` is for. 

This is the repository's solution to part 1:

```cypher
UNWIND split($data, '\n') AS part_number
WITH part_number, count(part_number) AS occurences
ORDER BY occurences DESC
LIMIT 3
RETURN reduce(p = 1, x IN collect(toInteger(part_number)) | p * x) AS part1;
```

Part 2 is the same query with `ORDER BY occurences ASC`. You can run it yourself on the puzzle's example, which the repository keeps as `solutions/2026/examples/day01.txt`:

```bash
relate --markdown --param "data=$(jq -Rs . < day01.txt)" "UNWIND split(\$data, '\n') AS part_number WITH part_number, count(part_number) AS occurences ORDER BY occurences DESC LIMIT 3 RETURN reduce(p = 1, x IN collect(toInteger(part_number)) | p * x) AS answer"
```

On the example it returns 186276, the answer the puzzle gives. Change `DESC` to `ASC` and it returns 193050.

## In your browser

The part to try first is the [web page](https://halftermeyer.github.io/AoC-2026/). Pick a day, edit the Cypher, and run it on the example or on your own input. Relate runs in the tab, and the page says your input never leaves it. You can:

- drop your `input.txt` on the box, open a file, or use the bookmarklet that carries the input from the puzzle page;
- edit the parameters bound next to `$data`;
- see each statement's rows, and the graph the run left behind, which you can query.

The page ships the solutions and never the puzzle inputs. A static page, an engine in WebAssembly and a query: that is the whole stack.

## What changed from Neo4j

The 2025 solutions were written for Neo4j, and the repository ports every one of them to Relate. The README keeps a short list of what that took, which is a useful map of where the two differ today:

- There is no APOC or GDS in Relate, so the optional GDS alternatives in days 4 and 5 are commented out.
- Explicit hop bounds are capped at 500, and an unbounded `->*` walk over a long chain overflows the browser's WebAssembly stack, so day 9 avoids them.
- A `CALL { … } IN TRANSACTIONS` loop should stay under 100k processed rows.

Each of these is a constraint of the browser build or of Relate itself, and the repository notes it where it applies. Read them before you port a hard puzzle.

## Follow along

The repository has a daily loop (`uv run aoc.py new 1`, then `uv run aoc.py 1 -e` for the example) and a setup script that installs the Relate CLI, the Python wheel and the Relate agent skill. If you solve a puzzle a different way, or hit a limit worth knowing about, tell us.

And if you have built something on Relate, we would like to feature it too. Give your GitHub repository the `relate` topic and it can show up on the [projects page](/projects/).

Thank you, Pierre, for putting Relate through twelve days of puzzles!

Relatedly,\
Archie & The Chords
