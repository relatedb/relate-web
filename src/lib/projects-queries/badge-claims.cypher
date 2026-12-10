// name: badge-claims :read
// The projects whose README points at an award badge, with the awards each holds.
// @returns fullName string The name as stored.
// @returns claims string[] The badges found, each 'award|owner/repo'.
// @returns awards string[] Ids of the awards it holds.
MATCH (p:Project) WHERE size(coalesce(p.badgeClaims, [])) > 0
OPTIONAL MATCH (p)-[:AWARDED]->(a:Award)
WITH p, collect(a.id) AS awards
RETURN p.fullName AS fullName, p.badgeClaims AS claims, awards ORDER BY fullName
