import { describe, it, expect } from "vitest";
import { validateLeague } from "../leaderboard";
import {
  discordText,
  issueUrl,
  missingFields,
  parseCardText,
  resolveClass,
  slugify,
  toEntry,
  type Submission,
} from "../submission";

// Real Tesseract output for a character card screenshot (full image and portrait cropped off)
const OCR_FULL = "N Rx | TheHoundHunter “\\\nANS 2 Level 39 Spirit Walker\n£ 7, Forbidden Rites\n";
const OCR_CROPPED = "TheHoundHunter 4\nLevel 39 Spirit Walker\nForbidden Rites\n";

const submission = (over: Partial<Submission> = {}): Submission => ({
  player: "Hexfist",
  character: "TheHoundHunter",
  class: "Huntress",
  ascendancy: "Spirit Walker",
  level: 39,
  mode: "hardcore",
  league: "Forbidden Rites",
  levelReachedAt: "2026-12-20",
  pobLink: "",
  ...over,
});

describe("parseCardText", () => {
  const expected = {
    character: "TheHoundHunter",
    level: 39,
    class: "Huntress",
    ascendancy: "Spirit Walker",
    league: "Forbidden Rites",
  };

  it("reads a cleanly cropped card", () => {
    expect(parseCardText(OCR_CROPPED)).toEqual(expected);
  });

  it("reads a card with OCR noise from the portrait", () => {
    expect(parseCardText(OCR_FULL)).toEqual(expected);
  });

  it("reads an unascended character", () => {
    expect(parseCardText("Freshspawn\nLevel 12 Mercenary\nStandard")).toEqual({
      character: "Freshspawn",
      level: 12,
      class: "Mercenary",
      ascendancy: "",
      league: "Standard",
    });
  });

  it("drops short junk words OCR picks up before the league name", () => {
    expect(parseCardText("TheHoundHunter\nLevel 39 Spirit Walker\nLA Forbidden Rites").league).toBe("Forbidden Rites");
    expect(parseCardText("TheHoundHunter\nLevel 39 Spirit Walker\nN X Standard").league).toBe("Standard");
  });

  it("keeps the league type words in the league name", () => {
    expect(parseCardText("Bob_Two\nLevel 90 Titan\nHC SSF Forbidden Rites").league).toBe("HC SSF Forbidden Rites");
  });

  it("finds the card inside a full screenshot with other text", () => {
    const text = "Characters\nPlay\nDelete\nSample_Hexfist\nLevel 97 Infernalist\nForbidden Rites\nCreate Character";
    expect(parseCardText(text)).toMatchObject({ character: "Sample_Hexfist", level: 97, class: "Witch" });
  });

  it("leaves fields blank when it can't read them", () => {
    expect(parseCardText("no card here")).toEqual({
      character: "",
      level: null,
      class: "",
      ascendancy: "",
      league: "",
    });
    expect(parseCardText("Name\nLevel 250 Gibberish")).toMatchObject({ level: null, class: "" });
  });
});

describe("resolveClass", () => {
  it("matches classes and ascendancies, ignoring case and punctuation", () => {
    expect(resolveClass("spirit walker")).toEqual({ class: "Huntress", ascendancy: "Spirit Walker" });
    expect(resolveClass("MASTER AT ARMS")).toEqual({ class: "Duelist", ascendancy: "Master-at-Arms" });
    expect(resolveClass("Acolyte of Chayula")).toEqual({ class: "Monk", ascendancy: "Acolyte of Chayula" });
    expect(resolveClass("Witch")).toEqual({ class: "Witch" });
    expect(resolveClass("Marauder")).toEqual({});
    expect(resolveClass("")).toEqual({});
  });
});

describe("missingFields", () => {
  it("lists what's still needed, including league type", () => {
    expect(missingFields(submission())).toEqual([]);
    expect(missingFields(submission({ mode: "", player: " ", level: null }))).toEqual([
      "Player",
      "Level",
      "League type",
    ]);
  });
});

describe("outputs", () => {
  it("issueUrl pre-fills the GitHub issue form", () => {
    const url = new URL(issueUrl(submission()));
    expect(url.origin + url.pathname).toBe("https://github.com/json-cam/CD-POE2-guild-wiki/issues/new");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      template: "leaderboard.yml",
      character: "TheHoundHunter",
      class: "Huntress",
      ascendancy: "Spirit Walker",
      level: "39",
      "level-reached": "2026-12-20",
      mode: "Hardcore",
      league: "Forbidden Rites",
    });
  });

  it("discordText follows the channel template", () => {
    expect(discordText(submission({ pobLink: "https://pobb.in/x" }))).toBe(
      [
        "Character: TheHoundHunter",
        "Class / Ascendancy: Huntress / Spirit Walker",
        "Level: 39 (reached on 2026-12-20)",
        "League: Forbidden Rites (Hardcore)",
        "PoB link: https://pobb.in/x",
        "+ screenshot attached",
      ].join("\n"),
    );
  });

  it("toEntry produces an entry that passes leaderboard validation", () => {
    const entry = toEntry(submission(), "2026-12-21");
    expect(entry).toEqual({
      id: "thehoundhunter-huntress",
      player: "Hexfist",
      character: "TheHoundHunter",
      class: "Huntress",
      ascendancy: "Spirit Walker",
      level: 39,
      levelReachedAt: "2026-12-20",
      mode: "hardcore",
      updatedAt: "2026-12-21",
    });
    const league = { league: "L", status: "active", startedAt: "2026-12-11", entries: [entry] };
    expect(validateLeague(league, "f")).toEqual([]);
  });

  it("slugify makes kebab-case ids", () => {
    expect(slugify("Sample_Hexfist Witch!")).toBe("sample-hexfist-witch");
  });
});
