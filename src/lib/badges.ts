// The badges of an award (ADR-0080): a flat two-segment image in the manner of shields.io, the
// event on the left and the award on the right, and the JSON that shields.io's endpoint badge reads
// (`img.shields.io/endpoint?url=...`). Both are static files, one set for each repository that holds
// an award, at /badges/<award>/<owner>/<repo>, lowercase. The address names the repository on
// purpose: a badge embedded in a README that is not the one it names, or one for an award the
// repository does not hold, is a claim the refresh can see (projects-badges.ts).
import type { AwardDef } from './projects.ts';

export const BADGE_ORIGIN = 'https://relatedb.ai';

export type Tone = 'gold' | 'silver' | 'bronze' | 'named';
const TONES: Record<Tone, { bg: string; fg: string }> = {
  gold: { bg: '#EF9F27', fg: '#412402' },
  silver: { bg: '#B4B2A9', fg: '#2C2C2A' },
  bronze: { bg: '#F0997B', fg: '#4A1B0C' },
  named: { bg: '#534AB7', fg: '#FFFFFF' },
};
const LABEL = { bg: '#444441', fg: '#F1EFE8' };

export const toneOf = (a: Pick<AwardDef, 'rank'>): Tone => (a.rank === 1 ? 'gold' : a.rank === 2 ? 'silver' : a.rank === 3 ? 'bronze' : 'named');

/** The words of a badge: what it is for, and what was won. A ranked place reads as "1st place". */
export function badgeText(a: Pick<AwardDef, 'title' | 'rank'>, event: string): { label: string; message: string } {
  const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
  return { label: event, message: a.rank ? `${ord(a.rank)} place` : a.title };
}

/** `/badges/<award>/<owner>/<repo>` without the extension, lowercase: a static host's paths are case-sensitive. */
export const badgePath = (awardId: string, fullName: string): string => `/badges/${awardId}/${fullName.toLowerCase()}`;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Verdana at 11px, a little over: the text is fitted to this width, so a browser with another font still fits.
const width = (s: string) => Math.ceil(s.length * 6.6);

/** The flat badge as SVG. */
export function badgeSvg(label: string, message: string, tone: Tone): string {
  const t = TONES[tone];
  const lw = width(label) + 12;
  const rw = width(message) + 12;
  const total = lw + rw;
  const text = (s: string, x: number, w: number, fill: string) =>
    `<text x="${x}" y="14" fill="${fill}" textLength="${w}" lengthAdjust="spacingAndGlyphs">${esc(s)}</text>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="20" role="img" aria-label="${esc(`${label}: ${message}`)}">` +
    `<title>${esc(`${label}: ${message}`)}</title>` +
    `<clipPath id="r"><rect width="${total}" height="20" rx="3"/></clipPath>` +
    `<g clip-path="url(#r)"><rect width="${lw}" height="20" fill="${LABEL.bg}"/><rect x="${lw}" width="${rw}" height="20" fill="${t.bg}"/></g>` +
    `<g font-family="Verdana,DejaVu Sans,sans-serif" font-size="11" font-weight="600">` +
    text(label, 6, lw - 12, LABEL.fg) +
    text(message, lw + 6, rw - 12, t.fg) +
    `</g></svg>\n`
  );
}

/** The endpoint JSON shields.io reads: https://shields.io/badges/endpoint-badge */
export function badgeJson(label: string, message: string, tone: Tone) {
  return { schemaVersion: 1, label, message, color: TONES[tone].bg.slice(1), labelColor: LABEL.bg.slice(1) };
}

/** The Markdown a winner pastes into a README: the image, linking to the page where winners are listed. */
export const embedMarkdown = (a: Pick<AwardDef, 'id' | 'title' | 'rank'>, event: string, fullName: string, page: string): string => {
  const { label, message } = badgeText(a, event);
  return `[![${label}: ${message}](${BADGE_ORIGIN}${badgePath(a.id, fullName)}.svg)](${BADGE_ORIGIN}${page})`;
};
