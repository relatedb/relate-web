// name: link-language :write
// Links a project to its main language.
// @param fullName string The repository as owner/name.
// @param language string The language's name.
MATCH (p:Project {fullName: $fullName}) MERGE (l:Language {name: $language}) MERGE (p)-[:WRITTEN_IN]->(l)
