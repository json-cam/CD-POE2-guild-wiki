import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import loader from "../leaderboard.data";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "leaderboard-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const write = (name: string, data: unknown) => {
  const file = path.join(dir, name);
  writeFileSync(file, typeof data === "string" ? data : JSON.stringify(data));
  return file;
};

const valid = {
  league: "Test League",
  status: "active",
  startedAt: "2026-12-11",
  entries: [
    {
      id: "hexfist-witch",
      player: "Hexfist",
      character: "HexfistTheBold",
      class: "Witch",
      level: 94,
      levelReachedAt: "2026-12-20",
      mode: "softcore",
      updatedAt: "2026-12-21",
    },
  ],
};

describe("leaderboard loader", () => {
  it("loads valid files", () => {
    const data = loader.load([write("a.json", valid)]);
    expect(data.leagues).toHaveLength(1);
    expect(data.leagues[0].entries[0].character).toBe("HexfistTheBold");
  });

  it("returns no leagues when there are no files", () => {
    expect(loader.load([]).leagues).toEqual([]);
  });

  it("fails the build on invalid data, naming the file and field", () => {
    const bad = { ...valid, entries: [{ ...valid.entries[0], level: 150 }] };
    const file = write("bad.json", bad);
    expect(() => loader.load([file])).toThrowError(/bad\.json: entries\[0\] \(hexfist-witch\)\.level/);
  });

  it("fails the build on malformed JSON", () => {
    expect(() => loader.load([write("broken.json", "{ not json")])).toThrowError(/broken\.json: invalid JSON/);
  });

  it("watches the repo's data folder", () => {
    expect(loader.watch).toEqual(["../../data/leaderboard/*.json"]);
  });

  it("the repo's own data files are valid", () => {
    const dataDir = path.resolve(__dirname, "../../../data/leaderboard");
    const files = readdirSync(dataDir)
      .filter((f) => f.endsWith(".json"))
      .map((f) => path.join(dataDir, f));
    expect(files.length).toBeGreaterThan(0);
    expect(() => loader.load(files)).not.toThrow();
  });
});
