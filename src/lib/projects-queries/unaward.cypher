// name: unaward :write
// Takes an award away from a project.
// @param fullName string The repository as owner/name.
// @param award string The award id.
MATCH (:Project {fullName: $fullName})-[r:AWARDED]->(:Award {id: $award}) DELETE r
