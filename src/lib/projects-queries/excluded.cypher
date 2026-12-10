// name: excluded :read
// The repositories a person excluded, with their reasons.
// @returns fullName string The name as stored.
// @returns reason string? Why it is out, when one was given.
MATCH (p:Project) WHERE coalesce(p.excluded, false)
RETURN p.fullName AS fullName, p.excludedReason AS reason
ORDER BY fullName
