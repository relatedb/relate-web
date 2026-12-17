// name: set-publications :write
// Sets the reading about a project: addresses of blog posts, papers, anything linkable. Ours, not GitHub's.
// @param fullName string The repository as owner/name.
// @param publications string[] The addresses, in the order to show (empty to clear).
// @returns fullName string The name as stored.
MATCH (p:Project {fullName: $fullName}) SET p.publications = $publications RETURN p.fullName AS fullName
