// name: apply-verdict :write
// Records a review's verdict: the project is reviewed, no longer pending, and hidden or shown.
// @param fullName string The repository as owner/name.
// @param at string When it was reviewed.
// @param hidden boolean Whether it is hidden after the verdict.
// @param hiddenBy string? 'model' when the review hid it.
// @param reason string? Why it was hidden.
// @param category string? The kind of project it was hidden as.
// @param summary string? The review's sentence on what it is for.
MATCH (p:Project {fullName: $fullName})
SET p.reviewedKey = p.contentKey, p.reviewedAt = $at, p.pending = false, p.hidden = $hidden, p.hiddenBy = $hiddenBy,
    p.hiddenReason = $reason, p.reviewCategory = $category, p.summary = $summary, p.reviewedReadmeKey = p.readmeKey
