// name: ranked-activity :read
// The listed projects of one scope that are shown (not hidden, pending or excluded; a fork that is half of a pair is shown with its upstream), best first by activity.
// @param official boolean true for the project's own repositories, false for the community's.
// @returns fullName string The name as stored.
// @returns url string Its GitHub address.
// @returns description string Its description.
// @returns stars number Its stars.
// @returns language string? Its main language.
// @returns pushedAt string The time of its last push; a pair's is the fork's.
// @returns createdAt string? The time the repository was created.
// @returns summary string? The review's sentence on what it is for.
// @returns themes string[] Theme ids.
// @returns topics string[] GitHub topics.
// @returns awards string[] Ids of the awards it holds.
// @returns source string 'discovered', 'official' or 'curated'.
// @returns kind string 'integration', 'tool' or 'app'; a project with none is an app.
// @returns note string? How a curated project supports relate.
// @returns docsUrl string? Where that support is documented.
// @returns videos string[]? Its demo videos.
// @returns links string[]? Where to try it: a live demo, a package, a write-up by its authors.
// @returns publications string[]? Reading about it: blog posts, papers, anything linkable.
// @returns eventIds string[] The events it took part in.
// @returns eventUrls string[] The address of its entry in each, in the same order (empty when it has none).
// @returns forkFullName string? The fork that maintains the integration, for a pair.
// @returns forkUrl string? Its GitHub address.
MATCH (p:Project) WHERE p.listed AND coalesce(p.hidden, false) = false AND coalesce(p.pending, false) = false AND coalesce(p.excluded, false) = false AND (coalesce(p.source, 'discovered') = 'official') = $official AND NOT (p)-[:FORK_OF]->(:Project)
OPTIONAL MATCH (p)-[:WRITTEN_IN]->(l:Language)
OPTIONAL MATCH (p)-[:ABOUT]->(th:Theme)
WITH p, l, collect(th.id) AS themes
OPTIONAL MATCH (p)-[:TAGGED]->(tp:Topic)
WITH p, l, themes, collect(tp.name) AS topics
OPTIONAL MATCH (p)-[:AWARDED]->(aw:Award)
WITH p, l, themes, topics, collect(aw.id) AS awards
OPTIONAL MATCH (p)-[pi:PARTICIPATED_IN]->(ev:Event)
WITH p, l, themes, topics, awards, collect(ev.id) AS eventIds, collect(pi.url) AS eventUrls
OPTIONAL MATCH (f:Project)-[:FORK_OF]->(p)
RETURN p.fullName AS fullName, p.url AS url, p.description AS description, p.stars AS stars, l.name AS language, coalesce(f.pushedAt, p.pushedAt) AS pushedAt, p.createdAt AS createdAt, p.summary AS summary, themes, topics, awards,
       coalesce(p.source, 'discovered') AS source, coalesce(p.kind, 'app') AS kind, p.note AS note, p.docsUrl AS docsUrl, p.videos AS videos, p.links AS links, p.publications AS publications, eventIds, eventUrls, f.fullName AS forkFullName, f.url AS forkUrl
ORDER BY pushedAt DESC, stars DESC, fullName
