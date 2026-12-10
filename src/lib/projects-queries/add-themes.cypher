// name: add-themes :write
// Files a project under themes. Does nothing to a project whose themes a person pinned.
// @param fullName string The repository as owner/name.
// @param themes string[] Theme ids.
MATCH (p:Project {fullName: $fullName}) WHERE coalesce(p.themeOverride, false) = false
UNWIND $themes AS t MERGE (n:Theme {id: t}) MERGE (p)-[:ABOUT]->(n)
