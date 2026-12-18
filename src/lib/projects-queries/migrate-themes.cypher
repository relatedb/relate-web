// name: migrate-themes :write
// ADR-0086, once: drops the old flags (a project is reviewed again for its category) and renames the
// review's hide reason. Repeating it does nothing.
MATCH (p:Project) WHERE p.themeOverride IS NOT NULL OR p.themed IS NOT NULL OR p.reviewCategory IS NOT NULL
SET p.hiddenAs = coalesce(p.hiddenAs, p.reviewCategory)
REMOVE p.themeOverride, p.themed, p.reviewCategory
