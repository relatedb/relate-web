// name: include :write
// Lets a repository back in. It is listed again by the next refresh, which reviews it as new.
// @param fullName string The repository as owner/name.
// @returns fullName string The name as stored.
MATCH (p:Project {fullName: $fullName})
SET p.excluded = false, p.excludedReason = null
RETURN p.fullName AS fullName
