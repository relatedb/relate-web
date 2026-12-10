// name: set-docs :write
// Sets where a curated project documents its support for relate.
// @param fullName string The repository as owner/name.
// @param docsUrl string? The address, null to clear it.
// @returns fullName string The name as stored.
MATCH (p:Project {fullName: $fullName}) WHERE p.source = 'curated' SET p.docsUrl = $docsUrl RETURN p.fullName AS fullName
