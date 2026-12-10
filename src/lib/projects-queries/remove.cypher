// name: remove :write
// Deletes a project a person added (source curated), with its edges. Nothing happens to a discovered one.
// @param fullName string The repository as owner/name.
MATCH (p:Project {fullName: $fullName}) WHERE p.source = 'curated' DETACH DELETE p
