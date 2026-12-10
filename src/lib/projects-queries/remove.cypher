// name: remove :write
// Deletes a project a person added, with its edges. Nothing happens to a discovered one.
// @param fullName string The repository as owner/name.
MATCH (p:Project {fullName: $fullName}) WHERE coalesce(p.curated, false) DETACH DELETE p
