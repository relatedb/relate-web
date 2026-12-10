// name: pin-themes-add :write
// Files a project under the themes a person chose, after pin-themes-clear.
// @param fullName string The repository as owner/name.
// @param themes string[] Theme ids.
MATCH (p:Project {fullName: $fullName}) UNWIND $themes AS t MERGE (n:Theme {id: t}) MERGE (p)-[:ABOUT]->(n)
