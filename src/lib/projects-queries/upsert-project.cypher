// name: upsert-project :write
// Creates or updates a discovered project from a refresh, marks it listed and drops its edges to
// owner, language and topics, which the next statements put back. A person's flags are left alone.
// @param fullName string The repository as owner/name.
// @param url string Its GitHub address.
// @param description string Its description, empty when it has none.
// @param stars number Its stars.
// @param pushedAt string The time of its last push.
// @param key string The hash of the text the review reads.
// @param pending boolean Whether it waits for a review.
// @param official boolean Whether it belongs to the project's own organization.
MERGE (p:Project {fullName: $fullName})
SET p.url = $url, p.description = $description, p.stars = $stars, p.pushedAt = $pushedAt, p.listed = true, p.contentKey = $key, p.pending = $pending, p.official = $official
WITH p
OPTIONAL MATCH (p)-[old:OWNED_BY|WRITTEN_IN|TAGGED]->() DELETE old
