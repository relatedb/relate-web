// name: uncategorised :read
// The shown community projects that were reviewed and fit no category.
// @returns fullName string The name as stored.
MATCH (p:Project) WHERE p.listed AND coalesce(p.hidden, false) = false AND coalesce(p.pending, false) = false AND coalesce(p.excluded, false) = false AND coalesce(p.source, 'discovered') <> 'official' AND coalesce(p.categorised, false) = true AND NOT (p)-[:FILED_UNDER]->(:Category)
RETURN p.fullName AS fullName ORDER BY fullName
