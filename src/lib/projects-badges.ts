// Misuse of the award badges (ADR-0080). A badge address names the award and the repository it was
// issued to, so a README that embeds one can be checked: the repository must be the one named and
// must hold the award. The refresh finds the claims in each README it reads and reports the ones
// that do not hold up. It only reports: a showcase list or a tutorial may quote a badge honestly,
// and a person decides what a claim means.

export interface BadgeClaim { award: string; repo: string }

const URL_RE = /relatedb\.ai\/badges\/([a-z0-9-]+)\/([a-z0-9._-]+)\/([a-z0-9._-]+?)(?:\.compact)?\.(?:svg|json)/gi;

/** The badges a README points at, lowercased and once each. Reads the raw text and its URL-decoded form: an endpoint badge carries our address encoded inside shields.io's. */
export function scanBadges(raw: string): BadgeClaim[] {
  let decoded = '';
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    // an undecodable README is scanned as it is
  }
  const seen = new Map<string, BadgeClaim>();
  for (const m of `${raw}\n${decoded}`.matchAll(URL_RE)) {
    const claim = { award: m[1].toLowerCase(), repo: `${m[2]}/${m[3]}`.toLowerCase() };
    seen.set(`${claim.award}|${claim.repo}`, claim);
  }
  return [...seen.values()];
}

export type FlagKind = 'unearned' | 'someone-elses';
export interface BadgeFlag { fullName: string; kind: FlagKind; award: string; repo: string }

/** What does not hold up in a repository's claims: a badge issued to another repository, or for an award it does not hold. */
export function flagClaims(fullName: string, claims: BadgeClaim[], held: string[]): BadgeFlag[] {
  const me = fullName.toLowerCase();
  const out: BadgeFlag[] = [];
  for (const c of claims) {
    if (c.repo !== me) out.push({ fullName, kind: 'someone-elses', ...c });
    else if (!held.includes(c.award)) out.push({ fullName, kind: 'unearned', ...c });
  }
  return out;
}
