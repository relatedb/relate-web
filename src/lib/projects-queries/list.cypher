// name: list :read
// Every stored project with the flags that decide whether it is shown.
// @returns fullName string The name as stored.
// @returns stars number? Its stars, none for a stub.
// @returns listed boolean Whether the last refresh, or a person, listed it.
// @returns pending boolean Whether it waits for a review.
// @returns hidden boolean Whether the review or a person hid it.
// @returns excluded boolean Whether a person excluded it.
// @returns curated boolean Whether a person added it.
// @returns official boolean Whether it belongs to the project's own organization.
MATCH (p:Project)
RETURN p.fullName AS fullName, p.stars AS stars, coalesce(p.listed, false) AS listed, coalesce(p.pending, false) AS pending, coalesce(p.hidden, false) AS hidden, coalesce(p.excluded, false) AS excluded, coalesce(p.curated, false) AS curated, coalesce(p.official, false) AS official
ORDER BY fullName
