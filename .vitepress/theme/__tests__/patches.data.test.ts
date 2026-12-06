import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import loader from "../patches.data";
import { isPatchSnapshot } from "../patches";

let dir: string;

const snapshot = {
  fetchedAt: "2026-11-06",
  versions: [
    { version: "0.5.5f", releaseDate: "2026-11-05 00:00:00" },
    { version: "0.5.5", releaseDate: "2026-09-04 00:00:00" },
  ],
  notesUrls: { "0.5.5f": "https://www.pathofexile.com/forum/view-thread/4012719" },
};

const steamItem = (title: string, date: string, gid = "1") => ({
  gid,
  title,
  date: Date.parse(`${date}T12:00:00Z`) / 1000,
  contents: "Read them here: https://www.pathofexile.com/forum/view-thread/4020000",
  feedname: "steam_community_announcements",
});

const write = (data: unknown) => {
  const file = path.join(dir, "patches.json");
  writeFileSync(file, typeof data === "string" ? data : JSON.stringify(data));
  return file;
};

const steamResponds = (items: unknown[]) =>
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ appnews: { newsitems: items } }))));

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "patches-"));
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("patches loader", () => {
  it("builds history from the snapshot", async () => {
    steamResponds([]);
    const data = await loader.load([write(snapshot)]);
    expect(data.fetchedAt).toBe("2026-11-06");
    expect(data.patches.map((p) => p.version)).toEqual(["0.5.5f", "0.5.5"]);
    expect(data.patches[0].notesUrl).toBe("https://www.pathofexile.com/forum/view-thread/4012719");
    expect(data.latest).toEqual(data.patches);
  });

  it("adds Steam patch notes newer than the snapshot to the latest list only", async () => {
    steamResponds([
      steamItem("Path of Exile 2: 1.0.0 Patch Notes", "2026-12-09", "9"),
      steamItem("Path of Exile 2 Full Release - Death Recap", "2026-11-30", "8"),
      steamItem("0.5.5 Patch Notes", "2026-09-02", "7"),
    ]);
    const data = await loader.load([write(snapshot)]);
    expect(data.latest.map((p) => p.version || p.title)).toEqual(["1.0.0", "0.5.5f", "0.5.5"]);
    expect(data.latest[0]).toMatchObject({ source: "steam", notesUrl: "https://www.pathofexile.com/forum/view-thread/4020000" });
    expect(data.patches).toHaveLength(2);
  });

  it("uses the snapshot alone when Steam is down", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
    const data = await loader.load([write(snapshot)]);
    expect(data.latest).toEqual(data.patches);
    expect(console.warn).toHaveBeenCalled();
  });

  it("fails the build when the snapshot is missing or invalid", async () => {
    steamResponds([]);
    await expect(loader.load([])).rejects.toThrow("data/patches.json is missing");
    await expect(loader.load([write({ versions: "nope" })])).rejects.toThrow("not a valid patch snapshot");
    await expect(loader.load([write("{ broken")])).rejects.toThrow();
  });

  it("watches the snapshot file", () => {
    expect(loader.watch).toEqual(["../../data/patches.json"]);
  });

  it("the repo's committed snapshot is valid", () => {
    const file = path.resolve(__dirname, "../../../data/patches.json");
    const data = JSON.parse(readFileSync(file, "utf8"));
    expect(isPatchSnapshot(data)).toBe(true);
    expect(data.versions.length).toBeGreaterThan(0);
  });
});
