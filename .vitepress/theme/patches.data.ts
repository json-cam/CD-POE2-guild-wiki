import { readFileSync } from "node:fs";
import { defineLoader } from "vitepress";
import { buildPatches, isPatchSnapshot, mergeLatest, steamPatchPosts, type Patch } from "./patches";
import { fetchSteamNews } from "./patchSources";

// Patch data at build time:
// - data/patches.json: committed wiki snapshot (full history). The wiki blocks Netlify's
//   build servers, so it's refreshed with `bun run patches:update` instead of fetched here.
//   It's data we own, so a missing or broken snapshot fails the build.
// - Steam news: patch-notes posts newer than the snapshot. Optional, so it fails soft.

export interface Data {
  patches: Patch[]; // wiki history, newest first (/patches page)
  latest: Patch[]; // history plus newer Steam posts (home page)
  fetchedAt: string; // snapshot date, YYYY-MM-DD
}

declare const data: Data;
export { data };

export default defineLoader({
  watch: ["../../data/patches.json"],
  async load([file]: string[]): Promise<Data> {
    if (!file) throw new Error("data/patches.json is missing. Run `bun run patches:update`.");
    const snapshot = JSON.parse(readFileSync(file, "utf8"));
    if (!isPatchSnapshot(snapshot)) throw new Error(`${file} is not a valid patch snapshot.`);

    const today = new Date().toISOString().slice(0, 10);
    const patches = buildPatches(snapshot.versions, snapshot.notesUrls, today);

    let steam: Patch[] = [];
    try {
      steam = steamPatchPosts(await fetchSteamNews());
    } catch (e) {
      console.warn("[patches] Steam news unavailable, using the snapshot only:", e);
    }

    const latest = mergeLatest(patches, steam);
    console.log(
      `[patches] ${patches.length} versions from snapshot (${snapshot.fetchedAt}), ` +
        `${latest.length - patches.length} newer from Steam`,
    );
    return { patches, latest, fetchedAt: snapshot.fetchedAt };
  },
});
