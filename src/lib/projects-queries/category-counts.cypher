// name: category-counts :read
// The shown community projects under each category.
// @returns id string The category id.
// @returns names string[] The projects filed under it.
MATCH (p:Project)-[:FILED_UNDER]->(t:Category) WHERE p.listed AND coalesce(p.hidden, false) = false AND coalesce(p.pending, false) = false AND coalesce(p.excluded, false) = false AND coalesce(p.source, 'discovered') <> 'official'
RETURN t.id AS id, collect(p.fullName) AS names
