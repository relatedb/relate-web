// name: remove-fork :write
// Deletes the fork record of a pair, before its upstream is removed.
// @param fullName string The upstream repository as owner/name.
MATCH (f:Project)-[:FORK_OF]->(p:Project {fullName: $fullName}) WHERE f.source = 'curated' DETACH DELETE f
