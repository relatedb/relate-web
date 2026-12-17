// name: set-devpost :write
// Sets what an event entry's submission adds to a project: its Devpost page, its demo video and the places to try it.
// @param fullName string The repository as owner/name.
// @param devpostUrl string? The submission's page, null to clear it.
// @param videoUrl string? The demo video, null to clear it.
// @param links string[] Where to try it (empty to clear).
// @returns fullName string The name as stored.
MATCH (p:Project {fullName: $fullName}) SET p.devpostUrl = $devpostUrl, p.videoUrl = $videoUrl, p.links = $links RETURN p.fullName AS fullName
