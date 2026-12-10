// name: set-readme :write
// Records the key of a project's README excerpt and the push it was read at.
// @param fullName string The repository as owner/name.
// @param key string? The hash of the cleaned excerpt, null when there is no README.
// @param at string The push the README was read at.
MATCH (p:Project {fullName: $fullName}) SET p.readmeKey = $key, p.readmePushedAt = $at
