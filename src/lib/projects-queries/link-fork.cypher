// name: link-fork :write
// Joins a fork to the upstream it maintains the relate integration for: the pair is one entry.
// @param fullName string The upstream repository as owner/name.
// @param fork string The fork as owner/name.
MATCH (u:Project {fullName: $fullName}), (f:Project {fullName: $fork}) MERGE (f)-[:FORK_OF]->(u)
