// name: readmes :read
// What the store knows of each project's README.
// @returns fullName string The name as stored.
// @returns pushedAt string? The push the README was read at.
// @returns key string? The hash of its excerpt, null when there is none.
MATCH (p:Project) RETURN p.fullName AS fullName, p.readmePushedAt AS pushedAt, p.readmeKey AS key
