// name: unparticipate :write
// Takes a project out of an event: the edge goes, the event stays.
// @param fullName string The repository as owner/name.
// @param event string The event's id.
// @returns fullName string The name as stored.
MATCH (p:Project {fullName: $fullName})-[r:PARTICIPATED_IN]->(e:Event {id: $event}) DELETE r RETURN p.fullName AS fullName
