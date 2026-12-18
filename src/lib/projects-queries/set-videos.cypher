// name: set-videos :write
// Sets the demo videos of a project: addresses, in the order to show. Ours, not GitHub's.
// @param fullName string The repository as owner/name.
// @param videos string[] The addresses (empty to clear).
// @returns fullName string The name as stored.
MATCH (p:Project {fullName: $fullName}) SET p.videos = $videos RETURN p.fullName AS fullName
