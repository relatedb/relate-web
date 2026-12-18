// name: to-review :read
// The listed projects the review must look at: never reviewed, or changed since, or not yet filed
// under a category, or reviewed under an earlier revision of the categories, or whose README changed. The project's own repositories are not screened.
// @param rev number The current revision of the categories (CATEGORIES_REVISION).
// @returns fullName string The name as stored.
// @returns description string The description, empty when there is none.
// @returns topics string[] The GitHub topics.
MATCH (p:Project) WHERE p.listed AND coalesce(p.source, 'discovered') <> 'official' AND (p.reviewedKey IS NULL OR p.reviewedKey <> p.contentKey OR (coalesce(p.categorised, false) = false AND coalesce(p.categoryOverride, false) = false) OR coalesce(p.reviewedReadmeKey, '') <> coalesce(p.readmeKey, '') OR coalesce(p.categoryRev, 0) < $rev)
OPTIONAL MATCH (p)-[:TAGGED]->(t:Topic)
WITH p, collect(t.name) AS topics
RETURN p.fullName AS fullName, p.description AS description, topics ORDER BY fullName
