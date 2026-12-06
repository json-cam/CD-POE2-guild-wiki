import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { FORM_FILE, FORM_NAME, HONEYPOT, buildFormData, type Submission } from "../submission";

// Netlify only accepts fields the deployed static form declares, so the static copy in
// public/forms/leaderboard.html must match what the submit page sends.
const html = readFileSync(path.resolve(__dirname, "../../../public/forms/leaderboard.html"), "utf8");
const formTag = /<form\b[^>]*>/.exec(html)?.[0] ?? "";
const inputs = [...html.matchAll(/<input\b[^>]*\bname="([^"]+)"/g)].map((m) => m[1]);

const s: Submission = {
  player: "p",
  character: "c",
  class: "Witch",
  ascendancy: "",
  level: 1,
  mode: "softcore",
  league: "l",
  levelReachedAt: "2026-12-05",
  pobLink: "",
};
const sent = [...new Set(buildFormData(s, new Blob(["x"])).keys())].filter((k) => k !== "form-name");

describe("Netlify form declaration", () => {
  it("is a Netlify form with the right name and honeypot", () => {
    expect(formTag).toContain(`name="${FORM_NAME}"`);
    expect(formTag).toContain('data-netlify="true"');
    expect(formTag).toContain(`netlify-honeypot="${HONEYPOT}"`);
  });

  it("declares every field the submit page sends, and no others", () => {
    expect([...inputs].sort()).toEqual([...sent].sort());
  });

  it("declares the screenshot as a file input", () => {
    expect(html).toMatch(new RegExp(`<input type="file" name="${FORM_FILE}">`));
  });
});
