// name: ranked-activity :read
// The listed projects of one scope that are shown (not hidden, pending or excluded), best first by activity.
// @param official boolean true for the project's own repositories, false for the community's.
// @returns fullName string The name as stored.
// @returns url string Its GitHub address.
// @returns description string Its description.
// @returns stars number Its stars.
// @returns language string? Its main language.
// @returns pushedAt string The time of its last push.
// @returns summary string? The review's sentence on what it is for.
// @returns themes string[] Theme ids.
MATCH (p:Project) WHERE p.listed AND coalesce(p.hidden, false) = false AND coalesce(p.pending, false) = false AND coalesce(p.excluded, false) = false AND coalesce(p.official, false) = $official
OPTIONAL MATCH (p)-[:WRITTEN_IN]->(l:Language)
OPTIONAL MATCH (p)-[:ABOUT]->(th:Theme)
WITH p, l, collect(th.id) AS themes
RETURN p.fullName AS fullName, p.url AS url, p.description AS description, p.stars AS stars, l.name AS language, p.pushedAt AS pushedAt, p.summary AS summary, themes
ORDER BY pushedAt DESC, stars DESC, fullName
