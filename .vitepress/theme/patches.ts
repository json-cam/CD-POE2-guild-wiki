// Pure patch logic: no fetching, no Vue. Used by patches.data.ts and tested directly.

export type PatchKind = "major" | "minor" | "hotfix";

export interface Patch {
  version: string;
  date: string; // YYYY-MM-DD
  kind: PatchKind;
  series: string; // e.g. "0.5"
  wikiUrl: string;
  notesUrl: string | null; // official GGG forum thread, if known
  upcoming: boolean;
}

export interface RawVersion {
  version: string;
  releaseDate: string; // as returned by the wiki, e.g. "2026-11-05 00:00:00"
}

export interface ParsedVersion {
  major: number;
  minor: number;
  patch: number;
  revision: string; // "" for the base release, "b", "c", ... for hotfixes
}

const VERSION_RE = /^(\d+)\.(\d+)\.(\d+)([a-z]*)$/;

export function parseVersion(version: string): ParsedVersion | null {
  const m = VERSION_RE.exec(version.trim());
  if (!m) return null;
  return { major: +m[1], minor: +m[2], patch: +m[3], revision: m[4] };
}

// x.y.0 = major (league/expansion), x.y.z = minor content patch, letter suffix = hotfix
export function patchKind(v: ParsedVersion): PatchKind {
  if (v.revision) return "hotfix";
  return v.patch === 0 ? "major" : "minor";
}

// Ascending order; revisions compare by length first so "z" < "aa"
export function compareVersions(a: ParsedVersion, b: ParsedVersion): number {
  return (
    a.major - b.major ||
    a.minor - b.minor ||
    a.patch - b.patch ||
    a.revision.length - b.revision.length ||
    (a.revision < b.revision ? -1 : a.revision > b.revision ? 1 : 0)
  );
}

export function wikiPageUrl(version: string): string {
  return `https://www.poe2wiki.net/wiki/Version_${encodeURIComponent(version)}`;
}

// Pulls the official forum URL from a version page's <ref name="Patch Notes"> citation
export function extractNotesUrl(wikitext: string): string | null {
  const ref = /<ref\s+name\s*=\s*"?Patch Notes"?\s*>([\s\S]*?)<\/ref>/i.exec(wikitext);
  if (!ref) return null;
  const url = /\|\s*url\s*=\s*(\S+)/.exec(ref[1])?.[1];
  return url && /^https:\/\/www\.pathofexile\.com\/forum\/view-thread\/\d+$/.test(url) ? url : null;
}

// Newest first. Drops entries with an unknown version format or a bad date.
export function buildPatches(
  raw: RawVersion[],
  notesUrls: Record<string, string>,
  today: string,
): Patch[] {
  const seen = new Set<string>();
  const rows: { parsed: ParsedVersion; patch: Patch }[] = [];

  for (const r of raw) {
    const parsed = parseVersion(r.version);
    const date = /^(\d{4}-\d{2}-\d{2})/.exec(r.releaseDate ?? "")?.[1];
    if (!parsed || !date || seen.has(r.version)) continue;
    seen.add(r.version);
    rows.push({
      parsed,
      patch: {
        version: r.version,
        date,
        kind: patchKind(parsed),
        series: `${parsed.major}.${parsed.minor}`,
        wikiUrl: wikiPageUrl(r.version),
        notesUrl: notesUrls[r.version] ?? null,
        upcoming: date > today,
      },
    });
  }

  return rows.sort((a, b) => compareVersions(b.parsed, a.parsed)).map((r) => r.patch);
}

export interface PatchSeries {
  series: string;
  patches: Patch[];
}

// Keeps the input order (newest first) for both groups and patches
export function groupBySeries(patches: Patch[]): PatchSeries[] {
  const groups: PatchSeries[] = [];
  for (const p of patches) {
    const last = groups[groups.length - 1];
    if (last && last.series === p.series) last.patches.push(p);
    else groups.push({ series: p.series, patches: [p] });
  }
  return groups;
}

export function formatDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

// "today", "3 days ago", "in 2 days"; both dates as YYYY-MM-DD
export function relativeDays(date: string, today: string): string {
  const days = Math.round((Date.parse(today) - Date.parse(date)) / 86_400_000);
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  if (days === -1) return "tomorrow";
  return days > 0 ? `${days} days ago` : `in ${-days} days`;
}
