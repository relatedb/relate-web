// name: award :write
// Gives a project an award: the award node is created from its definition if it is not stored yet,
// and the project is joined to it. Repeating it changes nothing. The refresh never writes this edge.
// @param fullName string The repository as owner/name.
// @param award string The award id.
// @param event string The event it belongs to.
// @param title string Its title.
// @param rank number? 1 for first place; none for a named award.
MATCH (p:Project {fullName: $fullName})
MERGE (a:Award {id: $award})
SET a.event = $event, a.title = $title, a.rank = $rank
MERGE (p)-[:AWARDED]->(a)
