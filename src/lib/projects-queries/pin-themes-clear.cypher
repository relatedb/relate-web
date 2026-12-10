// name: pin-themes-clear :write
// Pins a project's themes by hand: the review leaves them alone from now on. Drops the current ones.
// @param fullName string The repository as owner/name.
MATCH (p:Project {fullName: $fullName})
SET p.themed = true, p.themeOverride = true
WITH p OPTIONAL MATCH (p)-[old:ABOUT]->() DELETE old
