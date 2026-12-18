// name: pin-category-clear :write
// Pins a project's category by hand: the review leaves it alone from now on. Drops the current one.
// @param fullName string The repository as owner/name.
MATCH (p:Project {fullName: $fullName})
SET p.categorised = true, p.categoryOverride = true
WITH p OPTIONAL MATCH (p)-[old:FILED_UNDER]->() DELETE old
