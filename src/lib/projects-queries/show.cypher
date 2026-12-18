// name: show :read
// One project's fields and edges.
// @param fullName string The repository as owner/name.
// @returns fullName string The name as stored.
// @returns url string? Its GitHub address.
// @returns description string? Its description.
// @returns summary string? The review's sentence on what it is for.
// @returns stars number? Its stars.
// @returns pushedAt string? The time of its last push.
// @returns language string? Its main language.
// @returns category string? The id of its category.
// @returns features string[]? Features the review noted that are not what it is for.
// @returns featured boolean Whether a person featured it on its category's page.
// @returns topics string[] GitHub topics.
// @returns excluded boolean Whether a person excluded it.
// @returns excludedReason string? Why it is excluded.
// @returns hidden boolean Whether the review or a person hid it.
// @returns hiddenReason string? Why it was hidden.
// @returns source string 'discovered', 'official' or 'curated'.
// @returns kind string 'integration', 'tool' or 'app'.
// @returns note string? How a curated project supports relate.
// @returns docsUrl string? Where that support is documented.
// @returns videos string[]? Its demo videos.
// @returns homepage string? The website its author set on the repository.
// @returns publications string[]? Reading about it.
// @returns eventIds string[] The events it took part in.
// @returns eventUrls string[] The address of its entry in each.
// @returns fork string? The fork that maintains the integration, for a pair.
// @returns awards string[] Ids of the awards it holds.
MATCH (p:Project {fullName: $fullName})
OPTIONAL MATCH (p)-[:WRITTEN_IN]->(l:Language)
OPTIONAL MATCH (p)-[:FILED_UNDER]->(th:Category)
OPTIONAL MATCH (p)-[:TAGGED]->(tp:Topic)
WITH p, l, head(collect(DISTINCT th.id)) AS category, collect(DISTINCT tp.name) AS topics
OPTIONAL MATCH (p)-[:AWARDED]->(aw:Award)
WITH p, l, category, topics, collect(aw.id) AS awards
OPTIONAL MATCH (p)-[pi:PARTICIPATED_IN]->(ev:Event)
WITH p, l, category, topics, awards, collect(ev.id) AS eventIds, collect(pi.url) AS eventUrls
OPTIONAL MATCH (f:Project)-[:FORK_OF]->(p)
RETURN p.fullName AS fullName, p.url AS url, p.description AS description, p.summary AS summary, p.stars AS stars, p.pushedAt AS pushedAt, l.name AS language, category, topics, p.features AS features, coalesce(p.featured, false) AS featured,
       coalesce(p.excluded, false) AS excluded, p.excludedReason AS excludedReason, coalesce(p.hidden, false) AS hidden, p.hiddenReason AS hiddenReason, coalesce(p.source, 'discovered') AS source, coalesce(p.kind, 'app') AS kind, p.note AS note, p.docsUrl AS docsUrl, p.videos AS videos, p.homepage AS homepage, p.publications AS publications, eventIds, eventUrls, f.fullName AS fork, awards
