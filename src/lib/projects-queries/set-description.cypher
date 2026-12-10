// name: set-description :write
// Sets the description of a project a person added; a discovered project's belongs to GitHub.
// @param fullName string The repository as owner/name.
// @param description string The description.
// @returns fullName string The name as stored.
MATCH (p:Project {fullName: $fullName}) WHERE coalesce(p.curated, false) SET p.description = $description RETURN p.fullName AS fullName
