import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { defineLoader } from "vitepress";
import { isProofPath, parseLeagues, type League } from "./leaderboard";

// Reads data/leaderboard/*.json at build time. This is data we own, so invalid
// data fails the build (Netlify keeps the last good deploy live).

export interface Data {
  leagues: League[];
}

declare const data: Data;
export { data };

const publicDir = path.resolve(import.meta.dirname, "../../public");

// Screenshots stored in the site must exist, or the row would show a broken image
export function missingProofs(leagues: League[], dir = publicDir): string[] {
  return leagues.flatMap((l) =>
    l.entries
      .filter((e) => isProofPath(e.image) && !existsSync(path.join(dir, e.image!)))
      .map((e) => `${l.league}: ${e.id}: image file not found: public${e.image}`),
  );
}

export default defineLoader({
  watch: ["../../data/leaderboard/*.json"],
  load(files: string[]): Data {
    const leagues = parseLeagues(
      [...files].sort().map((file) => ({
        name: path.relative(process.cwd(), file),
        text: readFileSync(file, "utf8"),
      })),
    );
    const missing = missingProofs(leagues);
    if (missing.length) throw new Error(`Leaderboard data is invalid:\n  - ${missing.join("\n  - ")}`);
    return { leagues };
  },
});
