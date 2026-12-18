// name: set-kind :write
// Sets what kind of project it is: an integration, a tool or an app. A person's choice: the review leaves it alone.
// @param fullName string The repository as owner/name.
// @param kind string 'integration', 'tool' or 'app'.
// @returns fullName string The name as stored.
MATCH (p:Project {fullName: $fullName}) SET p.kind = $kind, p.kindOverride = true RETURN p.fullName AS fullName
