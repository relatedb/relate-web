// name: add :write
// Adds a project on purpose (source curated), or updates the one stored: listed, shown without waiting
// for a review, and never hidden by the model. The refresh reads its facts from GitHub directly and
// does not unlist it, as it does a project it found. Its owner, language and topic edges are dropped
// for the statements that follow to put back.
// @param fullName string The repository as owner/name.
// @param url string Its GitHub address.
// @param description string Its description, empty when it has none.
// @param stars number Its stars.
// @param pushedAt string The time of its last push.
// @param createdAt string? The time the repository was created.
// @param homepage string? The website its author set on the repository.
// @param key string The hash of the text the review reads.
// @param kind string 'integration', 'tool' or 'app'.
// @param note string? One sentence on how it supports relate.
// @param docsUrl string? Where that support is documented.
MERGE (p:Project {fullName: $fullName})
SET p.url = $url, p.description = $description, p.stars = $stars, p.pushedAt = $pushedAt, p.createdAt = $createdAt, p.homepage = $homepage, p.contentKey = $key,
    p.listed = true, p.pending = false, p.source = 'curated', p.override = true, p.kind = $kind, p.note = $note, p.docsUrl = $docsUrl,
    p.excluded = false, p.excludedReason = null
WITH p
OPTIONAL MATCH (p)-[old:OWNED_BY|WRITTEN_IN|TAGGED]->() DELETE old
