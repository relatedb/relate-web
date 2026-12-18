// name: set-featured :write
// Marks a project as featured on its category's page (ADR-0086), or not. A person's choice: the refresh and the review never write it.
// @param fullName string The repository as owner/name.
// @param featured boolean Whether it is featured.
// @returns fullName string The name as stored.
MATCH (p:Project {fullName: $fullName}) SET p.featured = $featured RETURN p.fullName AS fullName
