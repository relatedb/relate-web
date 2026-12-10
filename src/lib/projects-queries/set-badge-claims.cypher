// name: set-badge-claims :write
// Records the award badges a project's README points at, as 'award|owner/repo', replacing the last
// reading. Empty when the README points at none. Only the refresh writes it.
// @param fullName string The repository as owner/name.
// @param claims string[] The badges found, each 'award|owner/repo', lowercase.
MATCH (p:Project {fullName: $fullName}) SET p.badgeClaims = $claims
