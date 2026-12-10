// name: link-owner :write
// Links a project to its owner.
// @param fullName string The repository as owner/name.
// @param owner string The owner's login.
MATCH (p:Project {fullName: $fullName}) MERGE (o:Owner {login: $owner}) MERGE (p)-[:OWNED_BY]->(o)
