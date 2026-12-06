// Network fetchers for patch data (Node only: build time and scripts/update-patches.ts).
import { extractNotesUrl, type PatchSnapshot, type RawVersion, type SteamNewsItem } from "./patches";

const HEADERS = { "User-Agent": "guild-wiki-build/1.0 (static site build)" };
const timeout = () => AbortSignal.timeout(20_000);

// ---------- poe2wiki.net (blocks datacenter IPs such as Netlify's: use for the snapshot only) ----------

const WIKI_API = "https://www.poe2wiki.net/w/api.php";
const BATCH = 50; // MediaWiki's max titles per query

async function wikiApi(params: Record<string, string>): Promise<any> {
  const url = `${WIKI_API}?${new URLSearchParams({ format: "json", formatversion: "2", ...params })}`;
  const res = await fetch(url, { headers: HEADERS, signal: timeout() });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${params.action}`);
  const json = await res.json();
  if (json.error) throw new Error(`${json.error.code}: ${json.error.info}`);
  return json;
}

async function fetchVersions(): Promise<RawVersion[]> {
  const json = await wikiApi({ action: "cargoquery", tables: "versions", fields: "version,release_date", limit: "500" });
  return (json.cargoquery ?? []).map((r: any) => ({
    version: r.title.version,
    releaseDate: r.title["release date"],
  }));
}

// Official forum links, read from each version page's citation
async function fetchNotesUrls(versions: string[]): Promise<Record<string, string>> {
  const urls: Record<string, string> = {};
  for (let i = 0; i < versions.length; i += BATCH) {
    const titles = versions.slice(i, i + BATCH).map((v) => `Version ${v}`);
    const json = await wikiApi({
      action: "query",
      prop: "revisions",
      rvprop: "content",
      rvslots: "main",
      titles: titles.join("|"),
    });
    for (const page of json.query?.pages ?? []) {
      const url = extractNotesUrl(page.revisions?.[0]?.slots?.main?.content ?? "");
      if (url) urls[page.title.replace(/^Version /, "")] = url;
    }
  }
  return urls;
}

export async function fetchWikiSnapshot(today: string): Promise<PatchSnapshot> {
  const versions = await fetchVersions();
  if (!versions.length) throw new Error("wiki returned no versions");
  const notesUrls = await fetchNotesUrls(versions.map((v) => v.version));
  return { fetchedAt: today, versions, notesUrls };
}

// ---------- Steam (official public API, reachable from build servers) ----------

const STEAM_NEWS =
  "https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=2694490&count=50&feeds=steam_community_announcements&maxlength=0";

export async function fetchSteamNews(): Promise<SteamNewsItem[]> {
  const res = await fetch(STEAM_NEWS, { headers: HEADERS, signal: timeout() });
  if (!res.ok) throw new Error(`HTTP ${res.status} from Steam news`);
  const json = await res.json();
  return json.appnews?.newsitems ?? [];
}
