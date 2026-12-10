// name: refresh-curated :write
// Updates a curated project's stars and last push from GitHub and drops its language and topic
// edges, for link-language and link-topics to put back. Its description is a person's and stays.
// @param fullName string The repository as owner/name.
// @param stars number Its stars.
// @param pushedAt string The time of its last push.
// @param createdAt string? The time the repository was created.
MATCH (p:Project {fullName: $fullName}) WHERE p.source = 'curated'
SET p.stars = $stars, p.pushedAt = $pushedAt, p.createdAt = $createdAt
WITH p
OPTIONAL MATCH (p)-[old:WRITTEN_IN|TAGGED]->() DELETE old
