// name: apply-kind :write
// Records the review's view of who a project is for, and the features it noted. A discovered project
// takes it; a curated one only while its kind is still the default `app`; never one whose kind a person set.
// @param fullName string The repository as owner/name.
// @param kind string 'integration', 'tool' or 'app'.
// @param features string[] Features that are not what it is for.
MATCH (p:Project {fullName: $fullName}) WHERE coalesce(p.kindOverride, false) = false AND (coalesce(p.source, 'discovered') = 'discovered' OR (p.source = 'curated' AND coalesce(p.kind, 'app') = 'app'))
SET p.kind = $kind, p.features = $features
