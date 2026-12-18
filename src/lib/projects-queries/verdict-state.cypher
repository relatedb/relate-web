// name: verdict-state :read
// Who hid a project, and whether a person overrode the model, before a verdict is applied.
// @param fullName string The repository as owner/name.
// @returns hidden boolean? Whether it is hidden.
// @returns hiddenBy string? 'model' when the review hid it.
// @returns override boolean? Whether a person showed it again, so the model never hides it.
// @returns entered boolean Whether it is an entry in an event (ADR-0085): an entry is the author's to make, so the model never hides it.
MATCH (p:Project {fullName: $fullName})
OPTIONAL MATCH (p)-[:PARTICIPATED_IN]->(e:Event)
RETURN p.hidden AS hidden, p.hiddenBy AS hiddenBy, p.override AS override, count(e) > 0 AS entered
