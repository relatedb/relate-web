// name: link-topics :write
// Links a project to its GitHub topics.
// @param fullName string The repository as owner/name.
// @param topics string[] The topics, lowercase.
MATCH (p:Project {fullName: $fullName}) UNWIND $topics AS t MERGE (n:Topic {name: t}) MERGE (p)-[:TAGGED]->(n)
