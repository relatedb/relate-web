// name: set-note :write
// Sets the sentence on how a curated project supports relate.
// @param fullName string The repository as owner/name.
// @param note string? The sentence, null to clear it.
// @returns fullName string The name as stored.
MATCH (p:Project {fullName: $fullName}) WHERE p.source = 'curated' SET p.note = $note RETURN p.fullName AS fullName
