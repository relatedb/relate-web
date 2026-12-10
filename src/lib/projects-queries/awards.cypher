// name: awards :read
// Every award held, with the project that holds it and whether that project is shown.
// @returns award string The award id.
// @returns event string The event it belongs to.
// @returns rank number? 1 for first place; none for a named award.
// @returns fullName string The project holding it.
// @returns shown boolean Whether the project is listed, not hidden, pending or excluded.
MATCH (p:Project)-[:AWARDED]->(a:Award)
RETURN a.id AS award, a.event AS event, a.rank AS rank, p.fullName AS fullName,
       (p.listed AND coalesce(p.hidden, false) = false AND coalesce(p.pending, false) = false AND coalesce(p.excluded, false) = false) AS shown
ORDER BY event, rank, award, fullName
