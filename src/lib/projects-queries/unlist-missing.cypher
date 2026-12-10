// name: unlist-missing :write
// Marks unlisted the discovered projects a refresh no longer finds, keeping their history. A project
// a person added (curated) is not found by a search and stays listed.
// @param names string[] The names the refresh found.
MATCH (p:Project) WHERE NOT p.fullName IN $names AND coalesce(p.source, 'discovered') <> 'curated' SET p.listed = false
