// name: list :read
// Every stored project with the flags that decide whether it is shown.
// @returns fullName string The name as stored.
// @returns stars number? Its stars, none for a stub.
// @returns listed boolean Whether the last refresh, or a person, listed it.
// @returns pending boolean Whether it waits for a review.
// @returns hidden boolean Whether the review or a person hid it.
// @returns excluded boolean Whether a person excluded it.
// @returns source string 'discovered', 'official' or 'curated'.
// @returns kind string 'integration', 'tool' or 'app'.
MATCH (p:Project)
RETURN p.fullName AS fullName, p.stars AS stars, coalesce(p.listed, false) AS listed, coalesce(p.pending, false) AS pending, coalesce(p.hidden, false) AS hidden, coalesce(p.excluded, false) AS excluded, coalesce(p.source, 'discovered') AS source, coalesce(p.kind, 'app') AS kind
ORDER BY fullName
