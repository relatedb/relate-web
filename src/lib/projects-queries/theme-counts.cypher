// name: theme-counts :read
// The shown community projects under each theme.
// @returns id string The theme id.
// @returns names string[] The projects filed under it.
MATCH (p:Project)-[:ABOUT]->(t:Theme) WHERE p.listed AND coalesce(p.hidden, false) = false AND coalesce(p.pending, false) = false AND coalesce(p.excluded, false) = false AND coalesce(p.source, 'discovered') <> 'official'
RETURN t.id AS id, collect(p.fullName) AS names
