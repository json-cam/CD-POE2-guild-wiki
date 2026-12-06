import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { issueUrl } from "../submission";

// The submit page pre-fills .github/ISSUE_TEMPLATE/leaderboard.yml through URL params.
// GitHub matches params to field ids and only pre-fills text fields (not dropdowns).
const form = readFileSync(path.resolve(__dirname, "../../../.github/ISSUE_TEMPLATE/leaderboard.yml"), "utf8");

// [{ type, id }] for each form field
const fields = [...form.matchAll(/- type: (\w+)\n\s+id: ([\w-]+)/g)].map((m) => ({ type: m[1], id: m[2] }));

const params = [
  ...new URL(
    issueUrl({
      player: "p",
      character: "c",
      class: "Witch",
      ascendancy: "",
      level: 1,
      mode: "softcore",
      league: "l",
      levelReachedAt: "2026-12-05",
      pobLink: "",
    }),
  ).searchParams.keys(),
].filter((k) => k !== "template" && k !== "title");

describe("leaderboard issue form", () => {
  it("has a field for every param the submit page sends", () => {
    const ids = fields.map((f) => f.id);
    for (const p of params) expect(ids, `missing field id "${p}"`).toContain(p);
  });

  it("uses pre-fillable text fields for every param", () => {
    for (const p of params) {
      expect(fields.find((f) => f.id === p)?.type, `field "${p}" must be input or textarea`).toMatch(/^(input|textarea)$/);
    }
  });
});
