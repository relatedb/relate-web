// The badges of an award (ADR-0080): a flat two-segment image in the manner of shields.io, the
// event on the left and the award on the right, and the JSON that shields.io's endpoint badge reads
// (`img.shields.io/endpoint?url=...`). Both are static files, one set for each repository that holds
// an award, at /badges/<award>/<owner>/<repo>, lowercase. The address names the repository on
// purpose: a badge embedded in a README that is not the one it names, or one for an award the
// repository does not hold, is a claim the refresh can see (projects-badges.ts).
import { ICONS, ICON_CREDIT, type IconKey } from './badge-icons.ts';
import type { AwardDef } from './projects.ts';

export const BADGE_ORIGIN = 'https://relatedb.ai';

export type Tone = 'gold' | 'silver' | 'bronze' | 'named' | 'official';
const TONES: Record<Tone, { bg: string; fg: string }> = {
  gold: { bg: '#EF9F27', fg: '#412402' },
  silver: { bg: '#B4B2A9', fg: '#2C2C2A' },
  bronze: { bg: '#F0997B', fg: '#4A1B0C' },
  named: { bg: '#534AB7', fg: '#FFFFFF' },
  official: { bg: '#1D9E75', fg: '#04342C' },
};

/** The badge of the project's own repositories, `(Relate)-->(Official)`: one picture for all of them, at /badges/official[.compact].svg. */
export const OFFICIAL_BADGE = { label: 'Relate', message: 'Official', tone: 'official' as Tone, icon: 'check' as IconKey, path: '/badges/official' };

export const toneOf = (a: Pick<AwardDef, 'rank'>): Tone => (a.rank === 1 ? 'gold' : a.rank === 2 ? 'silver' : a.rank === 3 ? 'bronze' : 'named');

/** The words of a badge: what it is for, and what was won. A ranked place reads as "1st place". */
export function badgeText(a: Pick<AwardDef, 'title' | 'rank'>, event: string): { label: string; message: string } {
  const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
  return { label: event, message: a.rank ? `${ord(a.rank)} place` : a.title };
}

/** `/badges/<award>/<owner>/<repo>` without the extension, lowercase: a static host's paths are case-sensitive. */
export const badgePath = (awardId: string, fullName: string): string => `/badges/${awardId}/${fullName.toLowerCase()}`;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Sans-serif at 12px, a little over: the text is fitted to this width, so a browser with another font still fits.
const width = (s: string) => Math.ceil(s.length * 6.7);

// The Relate glyph (public/favicon.svg), 292 x 239, drawn 15 wide in the event's node.
const GLYPH =
  'M150.094 0C228.424 0 291.934 63.6447 291.934 142.142V229.849C291.934 234.903 287.837 239 282.783 239H198.854C193.8 239 189.703 234.903 189.703 229.849V142.142C189.703 120.259 171.93 102.449 150.094 102.449V0Z' +
  'M141.84 0C63.5093 0 0 63.6447 0 142.142L0 229.849C0 234.903 4.09702 239 9.15095 239H93.0801C98.134 239 102.231 234.903 102.231 229.849V142.142C102.231 120.259 120.003 102.449 141.84 102.449V0Z';
const GLYPH_W = 15;
const GLYPH_SCALE = GLYPH_W / 292;

// Colours switch with the reader's scheme, as GitHub applies prefers-color-scheme to an image: the
// event's node is the brand blue on light and its light tint on dark.
const STYLE =
  '.a{fill:#0A6190}.g{fill:#fff}.e{fill:#fff}.l{stroke:#5F5E5A}.h{fill:#5F5E5A}' +
  '@media (prefers-color-scheme:dark){.a{fill:#8FE3E8}.g{fill:#0E2A31}.e{fill:#0E2A31}.l{stroke:#B4B2A9}.h{fill:#B4B2A9}}';
const EDGE = 28; // the edge from one node to the next, head included: as long as the rank circle is wide, in both forms
const HEAD = 7; // the head is 7 long and 14 tall, so its point is a right angle

/** What the event's node says: the glyph stands for "Relate". */
export const eventWords = (label: string): string => label.replace(/^Relate\s+/i, '');

const R = 14; // a node's radius: the badge is 28 tall
const DISC = 11; // the white disc that holds an emoji inside the award's node
const ICON = 18; // the emoji's size on that disc

/** An emoji drawn at (x, y), `size` square, on a white disc of radius `DISC` centred there. */
const emoji = (icon: IconKey, cx: number, cy: number): string =>
  `<circle cx="${cx}" cy="${cy}" r="${DISC}" fill="#fff"/><svg x="${cx - ICON / 2}" y="${cy - ICON / 2}" width="${ICON}" height="${ICON}" viewBox="0 0 36 36">${ICONS[icon]}</svg>`;

/**
 * The badge as SVG, in the shape of the Cypher pattern `(Relate Hackathon 2026)-->(1st place)`: the
 * event's node, a short edge, the award's node. Both nodes are round. In the full form the event's
 * node holds the Relate glyph and the event's name, and the award's holds its emoji and its words.
 * In the compact form each holds only its mark: the glyph, and the emoji. The words are always in
 * the title and the aria-label.
 */
export function badgeSvg(label: string, message: string, tone: Tone, icon: IconKey, compact = false): string {
  const t = TONES[tone];
  const words = eventWords(label);
  const gx = (28 - GLYPH_W) / 2; // the glyph centred in a circle
  const n1 = compact ? 28 : 12 + GLYPH_W + 6 + width(words) + 12;
  const x2 = n1 + EDGE; // the edge ends where the award's node starts
  const w2 = compact ? 28 : 6 + 2 * DISC + 6 + width(message) + 12;
  const total = x2 + w2 + 1;
  const full = esc(`${label}: ${message}`);
  const text = (s: string, x: number, w: number, cls: string, fill?: string) =>
    `<text x="${x}" y="18" ${fill ? `fill="${fill}"` : `class="${cls}"`} textLength="${w}" lengthAdjust="spacingAndGlyphs">${esc(s)}</text>`;
  const node1 = compact
    ? `<circle class="a" cx="${R}" cy="${R}" r="${R}"/><path class="g" transform="translate(${gx},${(28 - 239 * GLYPH_SCALE) / 2}) scale(${GLYPH_SCALE})" d="${GLYPH}"/>`
    : `<rect class="a" x="1" y="1" width="${n1 - 1}" height="26" rx="13"/><path class="g" transform="translate(12,${(28 - 239 * GLYPH_SCALE) / 2}) scale(${GLYPH_SCALE})" d="${GLYPH}"/>`;
  const node2 = compact
    ? `<circle cx="${x2 + R}" cy="${R}" r="${R}" fill="${t.bg}"/>${emoji(icon, x2 + R, R)}`
    : `<rect x="${x2}" y="1" width="${w2}" height="26" rx="13" fill="${t.bg}"/>${emoji(icon, x2 + 6 + DISC, 14)}${text(message, x2 + 6 + 2 * DISC + 6, width(message), '', t.fg)}`;
  const y = 14;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="28" role="img" aria-label="${full}">` +
    `<title>${full}</title><!-- ${esc(ICON_CREDIT)} --><style>${STYLE}</style>` +
    node1 +
    `<line class="l" x1="${n1}" y1="${y}" x2="${x2 - HEAD + 1}" y2="${y}" stroke-width="1.5"/>` +
    `<polygon class="h" points="${x2 - HEAD},${y - HEAD} ${x2},${y} ${x2 - HEAD},${y + HEAD}"/>` +
    `<g font-family="Verdana,DejaVu Sans,sans-serif" font-size="12" font-weight="600">` +
    (compact ? '' : text(words, 12 + GLYPH_W + 6, width(words), 'e')) +
    node2 +
    `</g></svg>\n`
  );
}

/** The endpoint JSON shields.io reads: https://shields.io/badges/endpoint-badge */
export function badgeJson(label: string, message: string, tone: Tone) {
  return { schemaVersion: 1, label, message, color: TONES[tone].bg.slice(1), labelColor: '444441' };
}

/** The Markdown a winner pastes into a README: the image, linking to the page where winners are listed. */
export const embedMarkdown = (a: Pick<AwardDef, 'id' | 'title' | 'rank'>, event: string, fullName: string, page: string, compact = false): string => {
  const { label, message } = badgeText(a, event);
  return `[![${label}: ${message}](${BADGE_ORIGIN}${badgePath(a.id, fullName)}${compact ? '.compact' : ''}.svg)](${BADGE_ORIGIN}${page})`;
};
