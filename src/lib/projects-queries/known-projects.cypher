// name: known-projects :read
// What the refresh needs to know of each stored project before it updates them.
// @returns fullName string The name as stored.
// @returns reviewedKey string? The content key at the last review.
// @returns pending boolean? Whether the project is held back until its review.
// @returns source string? 'discovered', 'official' or 'curated'; none for a stub or a project stored before sources.
MATCH (p:Project) RETURN p.fullName AS fullName, p.reviewedKey AS reviewedKey, p.pending AS pending, p.source AS source
