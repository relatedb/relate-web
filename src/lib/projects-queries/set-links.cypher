// name: set-links :write
// Sets where to try a project: a live demo, a package, a write-up by its authors. Ours, not GitHub's.
// @param fullName string The repository as owner/name.
// @param links string[] The addresses (empty to clear).
// @returns fullName string The name as stored.
MATCH (p:Project {fullName: $fullName}) SET p.links = $links RETURN p.fullName AS fullName
