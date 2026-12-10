// name: clear-themes :write
// Marks a project as filed under themes and drops its themes, for the review to set again. Does
// nothing to a project whose themes a person pinned.
// @param fullName string The repository as owner/name.
MATCH (p:Project {fullName: $fullName}) WHERE coalesce(p.themeOverride, false) = false
SET p.themed = true
WITH p OPTIONAL MATCH (p)-[old:ABOUT]->() DELETE old
