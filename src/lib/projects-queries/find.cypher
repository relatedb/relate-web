// name: find :read
// The stored project whose name matches, ignoring case, as GitHub's names compare.
// @param fullName string The repository as owner/name.
// @returns fullName string The name as stored.
// @returns excluded boolean Whether a person excluded it.
// @returns source string 'discovered', 'official' or 'curated'.
MATCH (p:Project) WHERE toLower(p.fullName) = toLower($fullName)
RETURN p.fullName AS fullName, coalesce(p.excluded, false) AS excluded, coalesce(p.source, 'discovered') AS source
