// name: drop-themes :write
// ADR-0086, once: removes the Theme nodes and the edges to them.
MATCH (t:Theme) DETACH DELETE t
