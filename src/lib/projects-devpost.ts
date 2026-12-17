// What an event's Devpost export adds to the catalogue (ADR-0085 amended): for each submission its Devpost
// page, its demo video and the places to try it, matched to a repository. The export also holds names, emails,
// locations and colleges; this module reads the public columns only and nothing else leaves it.

export interface Submission {
  /** The repository as owner/name, as the submitter wrote it. */
  fullName: string;
  /** The submission's page on Devpost: the address of the entry. */
  entryUrl: string;
  videos: string[];
  /** Where to try it: not the repository, not the video. */
  links: string[];
}

/** RFC 4180: quoted fields with commas, doubled quotes and line breaks inside. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((f) => f !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f !== '')) rows.push(row);
  return rows;
}

const COLUMNS = { devpost: 'Submission Url', video: 'Video Demo Link', tryIt: '"Try it out" Links', repo: 'Public Git Hub Repo Url' } as const;

const web = (u: string): string | null => {
  try {
    const x = new URL(u.trim());
    return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null;
  } catch {
    return null;
  }
};

/** owner/name from a github.com address of a repository (a tree, a .git suffix or a trailing slash is fine), else null. */
export function repoOf(url: string): string | null {
  const m = /^https?:\/\/(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i.exec(url.trim());
  return m ? `${m[1]}/${m[2]}` : null;
}

/** The submissions in an export, one per repository (the first wins); `skipped` are rows with no GitHub repository. */
export function readSubmissions(csv: string): { submissions: Submission[]; skipped: number } {
  const [head, ...rows] = parseCsv(csv.replace(/^﻿/, ''));
  const at = Object.fromEntries(Object.entries(COLUMNS).map(([k, name]) => [k, head.indexOf(name)]));
  for (const [k, i] of Object.entries(at)) if (i < 0) throw new Error(`the export has no "${COLUMNS[k as keyof typeof COLUMNS]}" column`);
  const seen = new Set<string>();
  const submissions: Submission[] = [];
  let skipped = 0;
  for (const r of rows) {
    const fullName = repoOf(r[at.repo] ?? '');
    const devpostUrl = web(r[at.devpost] ?? '');
    if (!fullName || !devpostUrl) { skipped++; continue; }
    if (seen.has(fullName.toLowerCase())) continue;
    seen.add(fullName.toLowerCase());
    const video = web(r[at.video] ?? '');
    const links = (r[at.tryIt] ?? '').split(/[\s,]+/).map(web).filter((u): u is string => !!u && repoOf(u)?.toLowerCase() !== fullName.toLowerCase() && u !== video);
    submissions.push({ fullName, entryUrl: devpostUrl, videos: video ? [video] : [], links: [...new Set(links)] });
  }
  return { submissions, skipped };
}
