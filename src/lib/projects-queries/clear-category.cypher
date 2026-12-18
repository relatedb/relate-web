// name: clear-category :write
// Marks a project as categorised and drops its category, for the review to set again. Does
// nothing to a project whose category a person pinned.
// @param fullName string The repository as owner/name.
MATCH (p:Project {fullName: $fullName}) WHERE coalesce(p.categoryOverride, false) = false
SET p.categorised = true
WITH p OPTIONAL MATCH (p)-[old:FILED_UNDER]->() DELETE old
