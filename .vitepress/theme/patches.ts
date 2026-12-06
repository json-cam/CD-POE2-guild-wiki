// Pure patch logic: no fetching, no Vue. Used by patches.data.ts and tested directly.

export type PatchKind = "major" | "minor" | "hotfix";

export interface Patch {
  version: string; // "" for a Steam post without a version number
  title?: string; // Steam posts only, e.g. "Forbidden Rites Patch Notes"
  date: string; // YYYY-MM-DD
  kind: PatchKind;
  series: string; // e.g. "0.5"; "" for Steam posts
  wikiUrl: string; // wiki page, or the Steam post for Steam-only entries
  notesUrl: string | null; // official GGG forum thread, if known
  upcoming: boolean;
  source: "wiki" | "steam";
}

// Committed snapshot of the wiki's version list (data/patches.json), refreshed by scripts/update-patches.ts
export interface PatchSnapshot {
  fetchedAt: string; // YYYY-MM-DD
  versions: RawVersion[];
  notesUrls: Record<string, string>;
}

// The fields we use from Steam's ISteamNews/GetNewsForApp
export interface SteamNewsItem {
  gid: string;
  title: string;
  date: number; // unix seconds
  contents: string;
  feedname?: string;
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
        source: "wiki",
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

// ---------- snapshot and Steam ----------

export function isPatchSnapshot(v: unknown): v is PatchSnapshot {
  const s = v as PatchSnapshot;
  return (
    typeof s === "object" &&
    s !== null &&
    /^\d{4}-\d{2}-\d{2}$/.test(s.fetchedAt) &&
    Array.isArray(s.versions) &&
    s.versions.every((r) => typeof r?.version === "string" && typeof r?.releaseDate === "string") &&
    typeof s.notesUrls === "object" &&
    s.notesUrls !== null
  );
}

const STEAM_APP = "2694490";
const PATCH_POST_RE = /patch notes|hotfix/i;
const PREVIEW_RE = /preview|timeline|faq/i;

// GGG's patch-notes posts on Steam, as patches. Only real notes (no previews or FAQs).
export function steamPatchPosts(items: SteamNewsItem[]): Patch[] {
  return items
    .filter((n) => PATCH_POST_RE.test(n.title) && !PREVIEW_RE.test(n.title))
    .filter((n) => !n.feedname || n.feedname === "steam_community_announcements")
    .map((n): Patch => {
      const version = /\b(\d+\.\d+\.\d+[a-z]*)\b/.exec(n.title)?.[1] ?? "";
      const parsed = version ? parseVersion(version) : null;
      const forum = /https?:\/\/(?:www\.)?pathofexile\.com\/forum\/view-thread\/\d+/.exec(n.contents)?.[0];
      return {
        version: parsed ? version : "",
        title: n.title.replace(/^Path of Exile 2:\s*/i, "").trim(),
        date: new Date(n.date * 1000).toISOString().slice(0, 10),
        kind: parsed ? patchKind(parsed) : "major",
        series: "",
        wikiUrl: `https://store.steampowered.com/news/app/${STEAM_APP}/view/${n.gid}`,
        notesUrl: forum ? forum.replace(/^http:/, "https:").replace("//pathofexile", "//www.pathofexile") : null,
        upcoming: false,
        source: "steam",
      };
    });
}

// Home page list: Steam posts newer than the snapshot's newest release go on top
// (the wiki entry replaces them once the snapshot is refreshed).
export function mergeLatest(wiki: Patch[], steam: Patch[]): Patch[] {
  const newest = wiki.find((p) => !p.upcoming)?.date ?? "";
  const known = new Set(wiki.map((p) => p.version));
  const extra = steam
    .filter((p) => p.date > newest && !(p.version && known.has(p.version)))
    .sort((a, b) => b.date.localeCompare(a.date));
  const upcoming = wiki.filter((p) => p.upcoming);
  return [...upcoming, ...extra, ...wiki.filter((p) => !p.upcoming)];
}
