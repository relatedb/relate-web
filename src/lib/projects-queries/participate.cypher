// name: participate :write
// Records that a project took part in an event (ADR-0085): an edge to the event, which carries the address of its entry (empty when it has none). Repeating it changes the address.
// @param fullName string The repository as owner/name.
// @param event string The event's id, the one a collection and its awards name.
// @param url string The entry's page (Devpost), empty for none.
// @returns fullName string The name as stored.
MATCH (p:Project {fullName: $fullName})
MERGE (e:Event {id: $event})
MERGE (p)-[r:PARTICIPATED_IN]->(e)
SET r.url = $url
RETURN p.fullName AS fullName
