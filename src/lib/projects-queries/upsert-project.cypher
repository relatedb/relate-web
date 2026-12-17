// name: upsert-project :write
// Creates or updates a discovered project from a refresh, marks it listed and drops its edges to
// owner, language and topics, which the next statements put back. A person's flags are left alone.
// A curated project is never passed to it: the curated record wins.
// @param fullName string The repository as owner/name.
// @param url string Its GitHub address.
// @param description string Its description, empty when it has none.
// @param stars number Its stars.
// @param pushedAt string The time of its last push.
// @param createdAt string? The time the repository was created.
// @param homepage string? The website its author set on the repository.
// @param key string The hash of the text the review reads.
// @param pending boolean Whether it waits for a review.
// @param source string 'discovered', or 'official' for the project's own organization's repositories.
MERGE (p:Project {fullName: $fullName})
SET p.url = $url, p.description = $description, p.stars = $stars, p.pushedAt = $pushedAt, p.createdAt = $createdAt, p.homepage = $homepage, p.listed = true, p.contentKey = $key, p.pending = $pending, p.source = $source
WITH p
OPTIONAL MATCH (p)-[old:OWNED_BY|WRITTEN_IN|TAGGED]->() DELETE old
