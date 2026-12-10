// name: touch-refresh :write
// Records the day of the last refresh.
// @param at string The day, as YYYY-MM-DD.
MERGE (r:Refresh {id: 'latest'}) SET r.at = $at
