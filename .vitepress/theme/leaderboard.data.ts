import { readFileSync } from "node:fs";
import path from "node:path";
import { defineLoader } from "vitepress";
import { parseLeagues, type League } from "./leaderboard";

// Reads data/leaderboard/*.json at build time. This is data we own, so invalid
// data fails the build (Netlify keeps the last good deploy live).

export interface Data {
  leagues: League[];
}

declare const data: Data;
export { data };

export default defineLoader({
  watch: ["../../data/leaderboard/*.json"],
  load(files: string[]): Data {
    const leagues = parseLeagues(
      [...files].sort().map((file) => ({
        name: path.relative(process.cwd(), file),
        text: readFileSync(file, "utf8"),
      })),
    );
    return { leagues };
  },
});
