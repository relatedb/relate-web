// name: pin-category-add :write
// Files a project under the category a person chose, after pin-category-clear.
// @param fullName string The repository as owner/name.
// @param category string The category id.
MATCH (p:Project {fullName: $fullName}) MERGE (n:Category {id: $category}) MERGE (p)-[:FILED_UNDER]->(n)
