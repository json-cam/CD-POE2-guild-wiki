// Refreshes data/patches.json from poe2wiki.net. Run with: bun run patches:update
// The wiki blocks datacenter IPs (e.g. Netlify), so this runs locally or in a GitHub Action,
// not during the site build. Exits non-zero on failure and leaves the old snapshot untouched.

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fetchWikiSnapshot } from "../.vitepress/theme/patchSources";
import type { PatchSnapshot } from "../.vitepress/theme/patches";
import { localIsoDate } from "../.vitepress/theme/dates";

const file = path.join(import.meta.dirname, "..", "data", "patches.json");
const today = localIsoDate();

let previous: PatchSnapshot | null = null;
try {
  previous = JSON.parse(readFileSync(file, "utf8"));
} catch {
  // first run
}

const snapshot = await fetchWikiSnapshot(today);

// Only rewrite when the data changed, so unchanged runs don't create commits
const same =
  previous &&
  JSON.stringify(previous.versions) === JSON.stringify(snapshot.versions) &&
  JSON.stringify(previous.notesUrls) === JSON.stringify(snapshot.notesUrls);

if (same) {
  console.log(`No changes (${snapshot.versions.length} versions).`);
} else {
  writeFileSync(file, `${JSON.stringify(snapshot, null, 2)}\n`);
  const added = snapshot.versions.length - (previous?.versions.length ?? 0);
  console.log(`Updated data/patches.json: ${snapshot.versions.length} versions (${added >= 0 ? "+" : ""}${added}).`);
}
