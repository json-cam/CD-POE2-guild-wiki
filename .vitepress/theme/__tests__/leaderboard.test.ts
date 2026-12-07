import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  CLASSES,
  MODES,
  classLabel,
  filterEntries,
  findLeagueByName,
  isIsoDate,
  lastUpdated,
  parseLeagues,
  rankEntries,
  upsertEntry,
  validateLeague,
  type Entry,
  type League,
} from "../leaderboard";

const entry = (over: Partial<Entry> = {}): Entry => ({
  id: "hexfist-witch",
  player: "Hexfist",
  character: "HexfistTheBold",
  class: "Witch",
  ascendancy: "Infernalist",
  level: 94,
  levelReachedAt: "2026-12-20",
  mode: "softcore",
  updatedAt: "2026-12-21",
  ...over,
});

const league = (entries: unknown[], over: Record<string, unknown> = {}) => ({
  league: "Test League",
  status: "active",
  startedAt: "2026-12-11",
  entries,
  ...over,
});

describe("isIsoDate", () => {
  it("accepts real calendar dates only", () => {
    expect(isIsoDate("2026-12-11")).toBe(true);
    expect(isIsoDate("2028-02-29")).toBe(true);
    for (const v of ["2026-02-30", "2026-13-01", "2026-1-01", "12/11/2026", "", 20261211, null]) {
      expect(isIsoDate(v)).toBe(false);
    }
  });
});

describe("validateLeague", () => {
  it("accepts a valid league", () => {
    const entries = [entry(), entry({ id: "alt", milestones: { level90: "2026-12-15" } })];
    expect(validateLeague(league(entries), "f.json")).toEqual([]);
  });

  it("names the file, entry and field in errors", () => {
    const errors = validateLeague(league([entry({ level: 101 })]), "data/leaderboard/x.json");
    expect(errors).toEqual([
      "data/leaderboard/x.json: entries[0] (hexfist-witch).level: must be a whole number from 1 to 100",
    ]);
  });

  it("catches league-level problems", () => {
    const errors = validateLeague({ league: "", status: "live", startedAt: "soon", entries: "nope", extra: 1 }, "f");
    expect(errors.map((e) => e.split(": ")[1])).toEqual(["extra", "league", "status", "startedAt", "entries"]);
    expect(validateLeague([], "f")).toEqual(["f: must be a JSON object"]);
  });

  it.each([
    ["unknown field (typo)", { acsendancy: "Lich" }, "acsendancy: unknown field"],
    ["bad id", { id: "Hex Fist" }, "id: required, kebab-case"],
    ["unknown class", { class: "Marauder" }, "class: must be one of"],
    ["ascendancy from another class", { ascendancy: "Titan" }, "ascendancy: must be one of: Infernalist"],
    ["fractional level", { level: 90.5 }, "level: must be a whole number"],
    ["bad mode", { mode: "ruthless" }, "mode: must be one of"],
    ["http PoB link", { pobLink: "http://pobb.in/x" }, "pobLink: must be an https:// link"],
    ["http image", { image: "http://x/shot.png" }, "image: must be an https:// link or a file in /leaderboard/proofs/"],
    ["image outside proofs", { image: "/images/shot.png" }, "image: must be an https:// link or a file in /leaderboard/proofs/"],
    ["image not a picture", { image: "/leaderboard/proofs/x.svg" }, "image: must be an https:// link or a file in /leaderboard/proofs/"],
    ["date before league start", { levelReachedAt: "2026-12-01" }, "levelReachedAt: can't be before the league start"],
    ["reached after updated", { levelReachedAt: "2026-12-25" }, "levelReachedAt: can't be after updatedAt"],
    ["bad milestone date", { milestones: { level90: "2026-02-30" } }, "milestones.level90: must be a date"],
    ["unknown milestone", { milestones: { level100: "2026-12-20" } }, "milestones.level100: unknown milestone"],
    ["blank player", { player: "  " }, "player: required text"],
  ])("rejects %s", (_name, over, message) => {
    const errors = validateLeague(league([entry(over as Partial<Entry>)]), "f");
    expect(errors.some((e) => e.includes(message))).toBe(true);
  });

  it("rejects duplicate ids", () => {
    expect(validateLeague(league([entry(), entry()]), "f")).toEqual([
      "f: entries[1] (hexfist-witch).id: duplicate id",
    ]);
  });

  it("accepts a screenshot stored in the site", () => {
    expect(validateLeague(league([entry({ image: "/leaderboard/proofs/hexfist-witch-94.jpg" })]), "f")).toEqual([]);
  });

  it("allows leaving out the ascendancy", () => {
    expect(validateLeague(league([entry({ ascendancy: undefined })]), "f")).toEqual([]);
  });
});

describe("parseLeagues", () => {
  const file = (name: string, data: unknown) => ({ name, text: JSON.stringify(data) });

  it("sorts active leagues first, then newest", () => {
    const leagues = parseLeagues([
      file("a.json", league([], { league: "Old", status: "archived", startedAt: "2026-01-01" })),
      file("b.json", league([], { league: "Archived newer", status: "archived", startedAt: "2026-06-01" })),
      file("c.json", league([], { league: "Current", startedAt: "2026-12-11" })),
    ]);
    expect(leagues.map((l) => l.league)).toEqual(["Current", "Archived newer", "Old"]);
  });

  it("throws one error listing every problem across files", () => {
    expect(() =>
      parseLeagues([{ name: "broken.json", text: "{ nope" }, file("bad.json", league([entry({ level: 0 })]))]),
    ).toThrowError(/Leaderboard data is invalid:\n {2}- broken\.json: invalid JSON[\s\S]*\n {2}- bad\.json: entries\[0\]/);
  });

  it("rejects the same league in two files", () => {
    expect(() => parseLeagues([file("a.json", league([])), file("b.json", league([]))])).toThrowError(
      'league "Test League" appears in more than one file',
    );
  });

  it("returns no leagues for no files", () => {
    expect(parseLeagues([])).toEqual([]);
  });
});

describe("rankEntries", () => {
  it("ranks by level, then earliest levelReachedAt; exact ties share a rank", () => {
    const ranked = rankEntries([
      entry({ id: "c", character: "C", level: 95, levelReachedAt: "2026-12-20" }),
      entry({ id: "a", character: "A", level: 97, levelReachedAt: "2026-12-25" }),
      entry({ id: "b", character: "B", level: 95, levelReachedAt: "2026-12-18" }),
      entry({ id: "d", character: "D", level: 95, levelReachedAt: "2026-12-20" }),
      entry({ id: "e", character: "E", level: 90, levelReachedAt: "2026-12-14" }),
    ]);
    expect(ranked.map((e) => `${e.rank}:${e.id}`)).toEqual(["1:a", "2:b", "3:c", "3:d", "5:e"]);
  });

  it("does not mutate the input", () => {
    const input = [entry({ id: "x", level: 1 }), entry({ id: "y", level: 2 })];
    rankEntries(input);
    expect(input.map((e) => e.id)).toEqual(["x", "y"]);
  });
});

describe("filterEntries", () => {
  const entries = [
    entry({ id: "a", mode: "softcore", class: "Witch" }),
    entry({ id: "b", mode: "hardcore", class: "Witch" }),
    entry({ id: "c", mode: "hardcore", class: "Monk", ascendancy: "Invoker" }),
  ];

  it("filters by mode and class; empty filters keep everything", () => {
    expect(filterEntries(entries, {}).map((e) => e.id)).toEqual(["a", "b", "c"]);
    expect(filterEntries(entries, { mode: "hardcore" }).map((e) => e.id)).toEqual(["b", "c"]);
    expect(filterEntries(entries, { mode: "hardcore", class: "Witch" }).map((e) => e.id)).toEqual(["b"]);
    expect(filterEntries(entries, { mode: "", class: "" })).toHaveLength(3);
  });
});

describe("helpers", () => {
  it("lastUpdated is the newest updatedAt", () => {
    const l = league([entry({ updatedAt: "2026-12-20" }), entry({ id: "b", updatedAt: "2026-12-29" })]) as League;
    expect(lastUpdated(l)).toBe("2026-12-29");
    expect(lastUpdated(league([]) as League)).toBeNull();
  });

  it("classLabel shows ascendancy and class", () => {
    expect(classLabel({ class: "Witch", ascendancy: "Infernalist" })).toBe("Infernalist (Witch)");
    expect(classLabel({ class: "Witch" })).toBe("Witch");
  });

  it("every class has at least one ascendancy and no duplicates", () => {
    const all = Object.values(CLASSES).flat();
    expect(new Set(all).size).toBe(all.length);
    for (const list of Object.values(CLASSES)) expect(list.length).toBeGreaterThan(0);
  });
});

describe("upsertEntry", () => {
  const existing = entry({
    id: "hexfist-witch",
    level: 90,
    levelReachedAt: "2026-12-15",
    pobLink: "https://pobb.in/old",
    milestones: { level90: "2026-12-15" },
    updatedAt: "2026-12-15",
  });
  const base = league([existing]) as League;

  it("adds a new character without touching the input", () => {
    const r = upsertEntry(base, entry({ id: "newbie-monk", character: "Newbie", class: "Monk", ascendancy: undefined }));
    expect(r.action).toBe("added");
    expect(r.league.entries.map((e) => e.id)).toEqual(["hexfist-witch", "newbie-monk"]);
    expect(base.entries).toHaveLength(1);
  });

  it("keeps ids unique when adding", () => {
    const r = upsertEntry(base, entry({ id: "hexfist-witch", character: "Hexfist_Two" }));
    expect(r.entry.id).toBe("hexfist-witch-2");
  });

  it("updates the same character (any case), keeping id, milestones and PoB link", () => {
    const r = upsertEntry(base, entry({ id: "other", character: "hexfisttheBOLD", level: 94, levelReachedAt: "2026-12-20", pobLink: undefined, updatedAt: "2026-12-21" }));
    expect(r.action).toBe("updated");
    expect(r.entry).toMatchObject({
      id: "hexfist-witch",
      character: "HexfistTheBold",
      level: 94,
      levelReachedAt: "2026-12-20",
      pobLink: "https://pobb.in/old",
      milestones: { level90: "2026-12-15" },
      updatedAt: "2026-12-21",
    });
    expect(r.before).toEqual(existing);
    expect(r.warnings).toEqual([]);
  });

  it("keeps the image unless a new screenshot is sent", () => {
    const withImage = league([{ ...existing, image: "https://x/old.png" }]) as League;
    expect(upsertEntry(withImage, entry({ level: 95, levelReachedAt: "2026-12-20", image: undefined })).entry.image).toBe(
      "https://x/old.png",
    );
    expect(upsertEntry(withImage, entry({ level: 95, levelReachedAt: "2026-12-20", image: "https://x/new.png" })).entry.image).toBe(
      "https://x/new.png",
    );
  });

  it("keeps the earlier date when the level is the same", () => {
    const r = upsertEntry(base, entry({ level: 90, levelReachedAt: "2026-12-18", pobLink: "https://pobb.in/new", updatedAt: "2026-12-21" }));
    expect(r.entry.levelReachedAt).toBe("2026-12-15");
    expect(r.entry.pobLink).toBe("https://pobb.in/new");
  });

  it("reports no change when nothing but the date differs", () => {
    const r = upsertEntry(base, { ...existing, updatedAt: "2026-12-30" });
    expect(r.action).toBe("unchanged");
    expect(r.league).toBe(base);
  });

  it("warns about suspicious updates", () => {
    const r = upsertEntry(base, entry({ player: "SomeoneElse", class: "Monk", ascendancy: "Invoker", level: 80, levelReachedAt: "2026-12-16" }));
    expect(r.warnings).toEqual([
      'Player changes from "Hexfist" to "SomeoneElse". Is this the same person?',
      "Level goes down from 90 to 80.",
      "Class changes from Witch to Monk, which isn't possible in-game.",
    ]);
  });
});

describe("findLeagueByName", () => {
  const leagues = [
    { file: "a", league: { league: "Forbidden Rites" } as League },
    { file: "b", league: { league: "Hardcore Forbidden Rites" } as League },
    { file: "c", league: { league: "Runes of Aldur" } as League },
  ];
  const find = (name: string) => {
    const r = findLeagueByName(leagues, name);
    return r && { file: r.match.file, exact: r.exact };
  };

  it("matches ignoring case, spacing and punctuation", () => {
    expect(find("  forbidden   rites ")).toEqual({ file: "a", exact: true });
    expect(find("Forbidden Rites!")).toEqual({ file: "a", exact: true });
    expect(find("HARDCORE forbidden rites")).toEqual({ file: "b", exact: true });
  });

  it("falls back to a close name, flagged as not exact", () => {
    expect(find("Forbidden Rights")).toEqual({ file: "a", exact: false });
    expect(find("Forbiden Rites")).toEqual({ file: "a", exact: false });
    expect(find("Runes of Aldor")).toEqual({ file: "c", exact: false });
  });

  it("doesn't guess when nothing is close", () => {
    expect(find("Standard")).toBeUndefined();
    expect(find("Rites")).toBeUndefined();
    expect(find("")).toBeUndefined();
  });

  it("doesn't guess between two equally close leagues", () => {
    const two = [
      { file: "x", league: { league: "Ember League A" } as League },
      { file: "y", league: { league: "Ember League B" } as League },
    ];
    expect(findLeagueByName(two, "Ember Leage A")?.match.file).toBe("x");
    expect(findLeagueByName(two, "Ember League C")).toBeUndefined();
  });
});

// Property tests
const dateArb = fc
  .integer({ min: 0, max: 120 })
  .map((d) => new Date(Date.UTC(2026, 11, 11) + d * 86_400_000).toISOString().slice(0, 10));

const entryArb = fc
  .record({
    level: fc.integer({ min: 1, max: 100 }),
    levelReachedAt: dateArb,
    mode: fc.constantFrom(...MODES),
    class: fc.constantFrom(...Object.keys(CLASSES)),
    character: fc.string({ minLength: 1, maxLength: 8 }),
  })
  .map((r) => entry({ ...r, ascendancy: undefined, updatedAt: r.levelReachedAt }));

const entriesArb = fc
  .array(entryArb, { maxLength: 30 })
  .map((list) => list.map((e, i) => ({ ...e, id: `e-${i}` })));

describe("properties", () => {
  it("ranks start at 1 and either repeat (exact tie) or equal position + 1", () => {
    fc.assert(
      fc.property(entriesArb, (entries) => {
        const ranked = rankEntries(entries);
        ranked.forEach((e, i) => {
          if (i === 0) {
            expect(e.rank).toBe(1);
            return;
          }
          const prev = ranked[i - 1];
          const tied = prev.level === e.level && prev.levelReachedAt === e.levelReachedAt;
          expect(e.rank).toBe(tied ? prev.rank : i + 1);
        });
      }),
    );
  });

  it("ranking keeps every entry and orders by level then date", () => {
    fc.assert(
      fc.property(entriesArb, (entries) => {
        const ranked = rankEntries(entries);
        expect(ranked.map((e) => e.id).sort()).toEqual(entries.map((e) => e.id).sort());
        for (let i = 1; i < ranked.length; i++) {
          const [a, b] = [ranked[i - 1], ranked[i]];
          expect(a.level > b.level || (a.level === b.level && a.levelReachedAt <= b.levelReachedAt)).toBe(true);
        }
      }),
    );
  });

  it("filtering never adds entries and every result matches the filter", () => {
    fc.assert(
      fc.property(
        entriesArb,
        fc.constantFrom("", ...MODES),
        fc.constantFrom("", ...Object.keys(CLASSES)),
        (entries, mode, cls) => {
          const out = filterEntries(entries, { mode, class: cls });
          expect(out.length).toBeLessThanOrEqual(entries.length);
          for (const e of out) {
            expect(entries).toContain(e);
            if (mode) expect(e.mode).toBe(mode);
            if (cls) expect(e.class).toBe(cls);
          }
        },
      ),
    );
  });

  it("generated valid entries always pass validation", () => {
    fc.assert(
      fc.property(entriesArb, (entries) => {
        const valid = entries.map((e) => ({ ...e, character: e.character.trim() || "X" }));
        expect(validateLeague(league(valid), "f")).toEqual([]);
      }),
    );
  });
});
