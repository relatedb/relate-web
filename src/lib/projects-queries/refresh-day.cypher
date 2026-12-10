// name: refresh-day :read
// The day of the last refresh; no row for a store never refreshed.
// @returns at string The day, as YYYY-MM-DD.
MATCH (r:Refresh {id: 'latest'}) RETURN r.at AS at
