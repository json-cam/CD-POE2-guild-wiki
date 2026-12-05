import { defineLoader } from "vitepress";
import { buildPatches, extractNotesUrl, type Patch, type RawVersion } from "./patches";

// Patch list from poe2wiki.net's public MediaWiki API (build time only).
// Optional data: any failure logs and returns an empty list.

export interface Data {
  patches: Patch[];
  fetchedAt: string; // YYYY-MM-DD
}

declare const data: Data;
export { data };

const API = "https://www.poe2wiki.net/w/api.php";
const HEADERS = { "User-Agent": "guild-wiki-build/1.0 (static site build)" };
const BATCH = 50; // MediaWiki's max titles per query

async function api(params: Record<string, string>): Promise<any> {
  const url = `${API}?${new URLSearchParams({ format: "json", formatversion: "2", ...params })}`;
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${params.action}`);
  const json = await res.json();
  if (json.error) throw new Error(`${json.error.code}: ${json.error.info}`);
  return json;
}

async function fetchVersions(): Promise<RawVersion[]> {
  const json = await api({
    action: "cargoquery",
    tables: "versions",
    fields: "version,release_date",
    limit: "500",
  });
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
    const json = await api({
      action: "query",
      prop: "revisions",
      rvprop: "content",
      rvslots: "main",
      titles: titles.join("|"),
    });
    for (const page of json.query?.pages ?? []) {
      const text = page.revisions?.[0]?.slots?.main?.content ?? "";
      const url = extractNotesUrl(text);
      if (url) urls[page.title.replace(/^Version /, "")] = url;
    }
  }
  return urls;
}

export default defineLoader({
  async load(): Promise<Data> {
    const fetchedAt = new Date().toISOString().slice(0, 10);
    try {
      const raw = await fetchVersions();

      let notesUrls: Record<string, string> = {};
      try {
        notesUrls = await fetchNotesUrls(raw.map((r) => r.version));
      } catch (e) {
        console.warn("[patches] Official note links unavailable, using wiki links:", e);
      }

      const patches = buildPatches(raw, notesUrls, fetchedAt);
      console.log(`[patches] Loaded ${patches.length} versions from poe2wiki.net`);
      return { patches, fetchedAt };
    } catch (e) {
      console.warn("[patches] Could not load patch list, showing fallback:", e);
      return { patches: [], fetchedAt };
    }
  },
});
