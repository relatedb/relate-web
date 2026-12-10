// name: set-summary :write
// Sets the sentence on what a project is for. The review replaces it when the project is reviewed again.
// @param fullName string The repository as owner/name.
// @param summary string? The sentence, null to clear it.
// @returns fullName string The name as stored.
MATCH (p:Project {fullName: $fullName}) SET p.summary = $summary RETURN p.fullName AS fullName
