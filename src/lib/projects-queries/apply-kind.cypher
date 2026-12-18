// name: apply-kind :write
// Records the review's view of who a project is for, and the features it noted. Only a discovered
// project takes it, and not one whose kind a person set; a curated or official project's kind is theirs.
// @param fullName string The repository as owner/name.
// @param kind string 'integration', 'tool' or 'app'.
// @param features string[] Features that are not what it is for.
MATCH (p:Project {fullName: $fullName}) WHERE coalesce(p.source, 'discovered') = 'discovered' AND coalesce(p.kindOverride, false) = false
SET p.kind = $kind, p.features = $features
