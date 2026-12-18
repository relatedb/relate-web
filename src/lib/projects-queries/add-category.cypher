// name: add-category :write
// Files a project under its category. Does nothing to a project whose category a person pinned.
// @param fullName string The repository as owner/name.
// @param category string The category id.
MATCH (p:Project {fullName: $fullName}) WHERE coalesce(p.categoryOverride, false) = false
MERGE (n:Category {id: $category}) MERGE (p)-[:FILED_UNDER]->(n)
