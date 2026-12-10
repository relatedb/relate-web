// name: curated-names :read
// The curated repositories, a pair's fork included, for the refresh to read from GitHub.
// @returns fullName string The name as stored.
MATCH (p:Project) WHERE p.source = 'curated' RETURN p.fullName AS fullName ORDER BY fullName
