// name: exclude :write
// Keeps a repository out of the collection. Creates a stub when it is not stored yet, so a
// repository can be excluded before it is ever discovered. The refresh never clears the flag.
// @param fullName string The repository as owner/name.
// @param reason string? Why it is out; kept as the record of its absence.
// @returns fullName string The name as stored.
MERGE (p:Project {fullName: $fullName})
SET p.excluded = true, p.excludedReason = $reason, p.listed = false
RETURN p.fullName AS fullName
