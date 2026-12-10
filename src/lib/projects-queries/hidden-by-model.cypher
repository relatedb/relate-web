// name: hidden-by-model :read
// The projects the review has hidden, for the refresh log.
// @returns fullName string The name as stored.
// @returns category string? The kind of project it was hidden as.
// @returns reason string? Why it was hidden.
MATCH (p:Project) WHERE p.hidden AND p.hiddenBy = 'model'
RETURN p.fullName AS fullName, p.reviewCategory AS category, p.hiddenReason AS reason ORDER BY fullName
