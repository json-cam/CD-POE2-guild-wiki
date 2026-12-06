import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  buildPatches,
  compareVersions,
  extractNotesUrl,
  groupBySeries,
  isPatchSnapshot,
  mergeLatest,
  parseVersion,
  patchKind,
  relativeDays,
  steamPatchPosts,
  wikiPageUrl,
  type ParsedVersion,
  type RawVersion,
} from "../patches";

const raw = (version: string, date: string): RawVersion => ({
  version,
  releaseDate: `${date} 00:00:00`,
});

describe("parseVersion", () => {
  it("parses base releases and hotfixes", () => {
    expect(parseVersion("0.5.5")).toEqual({ major: 0, minor: 5, patch: 5, revision: "" });
    expect(parseVersion("0.4.0l")).toEqual({ major: 0, minor: 4, patch: 0, revision: "l" });
    expect(parseVersion("1.0.0")).toEqual({ major: 1, minor: 0, patch: 0, revision: "" });
  });

  it("rejects unknown formats", () => {
    for (const v of ["", "0.5", "v0.5.5", "0.5.5-beta", "0.5.5B", "abc"]) {
      expect(parseVersion(v)).toBeNull();
    }
  });
});

describe("patchKind", () => {
  it("classifies major, minor and hotfix", () => {
    expect(patchKind(parseVersion("0.5.0")!)).toBe("major");
    expect(patchKind(parseVersion("0.5.4")!)).toBe("minor");
    expect(patchKind(parseVersion("0.5.0b")!)).toBe("hotfix");
    expect(patchKind(parseVersion("0.5.4f")!)).toBe("hotfix");
  });
});

describe("compareVersions", () => {
  it("orders numerically, then by hotfix letter", () => {
    const sorted = ["0.10.0", "0.4.0l", "0.4.0", "0.4.0b", "1.0.0", "0.4.1"]
      .map((v) => parseVersion(v)!)
      .sort(compareVersions);
    expect(sorted.map((v) => `${v.major}.${v.minor}.${v.patch}${v.revision}`)).toEqual([
      "0.4.0",
      "0.4.0b",
      "0.4.0l",
      "0.4.1",
      "0.10.0",
      "1.0.0",
    ]);
  });

  it("puts double-letter revisions after z", () => {
    expect(compareVersions(parseVersion("0.4.0z")!, parseVersion("0.4.0aa")!)).toBeLessThan(0);
  });
});

describe("extractNotesUrl", () => {
  const page = (url: string) => `
==Patch notes==
Text.<ref name="Patch Notes" />
==References==
{{Reflist|refs=
<ref name="Patch Notes">{{cite web
| author     = Kieren_GGG
| title      = 0.5.5f Patch Notes
| url        = ${url}
| publisher  = Official Path of Exile Forums
}}</ref>
}}`;

  it("returns the official forum URL from the Patch Notes citation", () => {
    expect(extractNotesUrl(page("https://www.pathofexile.com/forum/view-thread/4012719"))).toBe(
      "https://www.pathofexile.com/forum/view-thread/4012719",
    );
  });

  it("ignores non-forum URLs and pages without the citation", () => {
    expect(extractNotesUrl(page("https://example.com/forum/view-thread/1"))).toBeNull();
    expect(extractNotesUrl("No references here.")).toBeNull();
    expect(extractNotesUrl("")).toBeNull();
  });
});

describe("buildPatches", () => {
  const today = "2026-12-05";

  it("sorts newest first and fills in derived fields", () => {
    const patches = buildPatches(
      [raw("0.5.4", "2026-06-25"), raw("0.5.5f", "2026-11-05"), raw("0.5.5", "2026-09-04")],
      { "0.5.5f": "https://www.pathofexile.com/forum/view-thread/4012719" },
      today,
    );
    expect(patches.map((p) => p.version)).toEqual(["0.5.5f", "0.5.5", "0.5.4"]);
    expect(patches[0]).toEqual({
      version: "0.5.5f",
      date: "2026-11-05",
      kind: "hotfix",
      series: "0.5",
      wikiUrl: "https://www.poe2wiki.net/wiki/Version_0.5.5f",
      notesUrl: "https://www.pathofexile.com/forum/view-thread/4012719",
      upcoming: false,
      source: "wiki",
    });
    expect(patches[1].notesUrl).toBeNull();
  });

  it("drops bad versions, bad dates and duplicates", () => {
    const patches = buildPatches(
      [
        raw("0.5.5", "2026-09-04"),
        raw("0.5.5", "2026-09-05"),
        raw("nope", "2026-09-04"),
        { version: "0.5.4", releaseDate: "" },
      ],
      {},
      today,
    );
    expect(patches.map((p) => `${p.version}@${p.date}`)).toEqual(["0.5.5@2026-09-04"]);
  });

  it("marks future releases as upcoming", () => {
    const patches = buildPatches([raw("1.0.0", "2026-12-11"), raw("0.5.5f", today)], {}, today);
    expect(patches.map((p) => p.upcoming)).toEqual([true, false]);
  });
});

describe("groupBySeries", () => {
  it("groups consecutive patches by major.minor, keeping order", () => {
    const patches = buildPatches(
      [raw("0.5.0", "2026-05-29"), raw("0.4.0l", "2026-05-01"), raw("0.5.1", "2026-06-01")],
      {},
      "2026-12-05",
    );
    expect(groupBySeries(patches).map((g) => [g.series, g.patches.map((p) => p.version)])).toEqual([
      ["0.5", ["0.5.1", "0.5.0"]],
      ["0.4", ["0.4.0l"]],
    ]);
  });
});

describe("relativeDays", () => {
  it("describes the gap in days", () => {
    expect(relativeDays("2026-12-05", "2026-12-05")).toBe("today");
    expect(relativeDays("2026-12-04", "2026-12-05")).toBe("yesterday");
    expect(relativeDays("2026-11-05", "2026-12-05")).toBe("30 days ago");
    expect(relativeDays("2026-12-11", "2026-12-05")).toBe("in 6 days");
  });
});

describe("wikiPageUrl", () => {
  it("builds the wiki page URL", () => {
    expect(wikiPageUrl("0.4.0l")).toBe("https://www.poe2wiki.net/wiki/Version_0.4.0l");
  });
});

describe("isPatchSnapshot", () => {
  it("accepts a valid snapshot and rejects broken ones", () => {
    const ok = { fetchedAt: "2026-12-05", versions: [{ version: "0.5.5", releaseDate: "2026-09-04" }], notesUrls: {} };
    expect(isPatchSnapshot(ok)).toBe(true);
    expect(isPatchSnapshot({ ...ok, fetchedAt: "today" })).toBe(false);
    expect(isPatchSnapshot({ ...ok, versions: [{ version: 1 }] })).toBe(false);
    expect(isPatchSnapshot({ ...ok, notesUrls: null })).toBe(false);
    expect(isPatchSnapshot(null)).toBe(false);
  });
});

describe("steamPatchPosts", () => {
  const item = (title: string, contents = "", feedname = "steam_community_announcements") => ({
    gid: "42",
    title,
    date: Date.parse("2026-09-02T20:00:00Z") / 1000,
    contents,
    feedname,
  });

  it("keeps patch notes and hotfixes, skipping previews, FAQs and other news", () => {
    const posts = steamPatchPosts([
      item("0.5.4b Patch Notes"),
      item("Path of Exile 2: Forbidden Rites Patch Notes and Item Filter Information"),
      item("Path of Exile 2 0.5.4 Patch Preview"),
      item("Path of Exile 2 0.4.0d Patch Notes Preview"),
      item("Path of Exile 2: Forbidden Rites FAQ"),
      item("ExileCon 2026 Merchandise"),
      item("0.5.4c Patch Notes", "", "GamingOnLinux"),
    ]);
    expect(posts.map((p) => p.version || p.title)).toEqual([
      "0.5.4b",
      "Forbidden Rites Patch Notes and Item Filter Information",
    ]);
  });

  it("fills in version, kind, date and links", () => {
    const [post] = steamPatchPosts([item("0.5.4b Patch Notes", "See http://pathofexile.com/forum/view-thread/3990001 now")]);
    expect(post).toEqual({
      version: "0.5.4b",
      title: "0.5.4b Patch Notes",
      date: "2026-09-02",
      kind: "hotfix",
      series: "",
      wikiUrl: "https://store.steampowered.com/news/app/2694490/view/42",
      notesUrl: "https://www.pathofexile.com/forum/view-thread/3990001",
      upcoming: false,
      source: "steam",
    });
  });

  it("treats posts without a version as major releases", () => {
    const [post] = steamPatchPosts([item("Path of Exile 2: Forbidden Rites Patch Notes")]);
    expect(post).toMatchObject({ version: "", kind: "major", title: "Forbidden Rites Patch Notes", notesUrl: null });
  });
});

describe("mergeLatest", () => {
  const today = "2026-12-05";
  const wiki = buildPatches([raw("0.5.5f", "2026-11-05"), raw("0.5.5", "2026-09-04")], {}, today);
  const steam = (version: string, date: string, title = `${version} Patch Notes`) =>
    ({ ...wiki[0], version, title, date, source: "steam", kind: "major" }) as const;

  it("puts Steam posts newer than the snapshot on top, newest first", () => {
    const merged = mergeLatest(wiki, [steam("", "2026-11-20", "A"), steam("", "2026-12-01", "B")]);
    expect(merged.map((p) => p.title ?? p.version)).toEqual(["B", "A", "0.5.5f", "0.5.5"]);
  });

  it("drops Steam posts already covered by the snapshot", () => {
    expect(mergeLatest(wiki, [steam("0.5.5", "2026-09-02"), steam("0.5.5f", "2026-11-20")])).toEqual(wiki);
  });

  it("keeps upcoming wiki releases above Steam posts", () => {
    const withUpcoming = buildPatches([raw("1.0.0", "2026-12-11"), raw("0.5.5f", "2026-11-05")], {}, today);
    const merged = mergeLatest(withUpcoming, [steam("", "2026-12-01", "Notes")]);
    expect(merged.map((p) => p.title ?? p.version)).toEqual(["1.0.0", "Notes", "0.5.5f"]);
  });
});

// Property tests
const versionArb = fc
  .record({
    major: fc.nat(3),
    minor: fc.nat(12),
    patch: fc.nat(9),
    revision: fc.constantFrom("", "b", "c", "f", "l", "z", "aa"),
  })
  .map((v): ParsedVersion => v);

const versionString = (v: ParsedVersion) => `${v.major}.${v.minor}.${v.patch}${v.revision}`;

const dateArb = fc
  .date({ min: new Date("2024-12-01T00:00:00Z"), max: new Date("2027-12-31T00:00:00Z"), noInvalidDate: true })
  .map((d) => d.toISOString().slice(0, 10));

describe("properties", () => {
  it("parseVersion round-trips any valid version", () => {
    fc.assert(
      fc.property(versionArb, (v) => {
        expect(parseVersion(versionString(v))).toEqual(v);
      }),
    );
  });

  it("compareVersions is antisymmetric and zero only for equal versions", () => {
    fc.assert(
      fc.property(versionArb, versionArb, (a, b) => {
        // Sum, not negation: -Math.sign(0) is -0, which toBe treats as different from 0
        expect(Math.sign(compareVersions(a, b)) + Math.sign(compareVersions(b, a))).toBe(0);
        expect(compareVersions(a, b) === 0).toBe(versionString(a) === versionString(b));
      }),
    );
  });

  it("buildPatches output is sorted, unique and never larger than the input", () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(versionArb, dateArb), { maxLength: 40 }), dateArb, (rows, today) => {
        const input = rows.map(([v, d]) => raw(versionString(v), d));
        const out = buildPatches(input, {}, today);
        expect(out.length).toBeLessThanOrEqual(input.length);
        expect(new Set(out.map((p) => p.version)).size).toBe(out.length);
        for (let i = 1; i < out.length; i++) {
          expect(compareVersions(parseVersion(out[i - 1].version)!, parseVersion(out[i].version)!)).toBeGreaterThan(0);
        }
      }),
    );
  });

  it("groupBySeries keeps every patch exactly once, in order", () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(versionArb, dateArb), { maxLength: 40 }), (rows) => {
        const patches = buildPatches(rows.map(([v, d]) => raw(versionString(v), d)), {}, "2026-12-05");
        expect(groupBySeries(patches).flatMap((g) => g.patches)).toEqual(patches);
      }),
    );
  });
});
