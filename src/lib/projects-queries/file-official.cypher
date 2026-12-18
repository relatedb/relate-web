// name: file-official :write
// Files one of the project's own repositories under Relate, once: a repository already there is left alone.
// @param fullName string The repository as owner/name.
MATCH (p:Project {fullName: $fullName}) WHERE NOT (p)-[:FILED_UNDER]->(:Category {id: 'relate'})
SET p.categorised = true, p.categoryOverride = true
WITH p OPTIONAL MATCH (p)-[old:FILED_UNDER]->() DELETE old
WITH DISTINCT p MERGE (n:Category {id: 'relate'}) MERGE (p)-[:FILED_UNDER]->(n)
