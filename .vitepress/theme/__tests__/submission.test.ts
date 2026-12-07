import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { CLASSES, MODES, isProofPath, validateLeague } from "../leaderboard";
import {
  FORM_FILE,
  FORM_NAME,
  HONEYPOT,
  buildFormData,
  discordText,
  formFields,
  imageExt,
  parseDiscordText,
  parseFormData,
  proofPath,
  issueUrl,
  missingFields,
  parseCardText,
  parseIssueBody,
  parseMode,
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
        "Player: Hexfist",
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

// Body of a real submission (issue #6), as GitHub renders the issue form
const ISSUE_BODY = `### Player (Discord or guild display name)

JSON

### Character name

TheHoundHunter

### Class

Huntress

### Ascendancy (leave blank if not ascended yet)

Spirit Walker

### Level

39

### Date you reached this level

2026-12-05

### League type

Softcore

### League name (as shown on your character)

Forbidden Rites

### PoB link (optional)

_No response_

### Proof

<img width="444" height="141" alt="Screenshot" src="https://github.com/user-attachments/assets/be29757f" />`;

describe("parseIssueBody", () => {
  it("reads every field of a submitted issue", () => {
    expect(parseIssueBody(ISSUE_BODY)).toEqual({
      submission: {
        player: "JSON",
        character: "TheHoundHunter",
        class: "Huntress",
        ascendancy: "Spirit Walker",
        level: 39,
        mode: "softcore",
        league: "Forbidden Rites",
        levelReachedAt: "2026-12-05",
        pobLink: "",
        image: "https://github.com/user-attachments/assets/be29757f",
      },
      hasProofImage: true,
    });
  });

  it("takes the first proof image, from an <img> tag or markdown, https only", () => {
    const withProof = (proof: string) => parseIssueBody(ISSUE_BODY.replace(/<img[^>]*>/, proof)).submission.image;
    expect(withProof('<img src="https://x/1.png" /> <img src="https://x/2.png" />')).toBe("https://x/1.png");
    expect(withProof("![shot](https://x/y.png)")).toBe("https://x/y.png");
    expect(withProof('<img src="http://x/insecure.png" />')).toBe("");
    expect(withProof("_No response_")).toBe("");
  });

  it("toEntry carries the image into the entry", () => {
    const entry = toEntry(parseIssueBody(ISSUE_BODY).submission, "2026-12-06");
    expect(entry.image).toBe("https://github.com/user-attachments/assets/be29757f");
    expect(Object.keys(entry).slice(-2)).toEqual(["image", "updatedAt"]);
  });

  it("round-trips through toEntry into a valid entry", () => {
    const entry = toEntry(parseIssueBody(ISSUE_BODY).submission, "2026-12-06");
    const league = { league: "Forbidden Rites", status: "active", startedAt: "2026-09-04", entries: [entry] };
    expect(validateLeague(league, "f")).toEqual([]);
  });

  it("normalises free-text class, ascendancy and league type", () => {
    const body = ISSUE_BODY.replace("\nHuntress\n", "\nhuntress\n")
      .replace("Spirit Walker", "spirit walker")
      .replace("Softcore", "hc ssf")
      .replace("\n39\n", "\nlevel 39\n");
    expect(parseIssueBody(body).submission).toMatchObject({
      class: "Huntress",
      ascendancy: "Spirit Walker",
      mode: "hcssf",
      level: 39,
    });
  });

  it("keeps unknown values as typed so validation can name them", () => {
    const body = ISSUE_BODY.replace("\nHuntress\n", "\nMarauder\n").replace("Spirit Walker", "Juggernaut");
    expect(parseIssueBody(body).submission).toMatchObject({ class: "Marauder", ascendancy: "Juggernaut" });
  });

  it("handles Windows line endings, empty answers and missing proof", () => {
    const body = ISSUE_BODY.replace(/<img[^>]*>/, "_No response_").replace(/\n/g, "\r\n");
    const parsed = parseIssueBody(body);
    expect(parsed.hasProofImage).toBe(false);
    expect(parsed.submission.character).toBe("TheHoundHunter");
    expect(parsed.submission.pobLink).toBe("");
  });

  it("detects markdown image proof", () => {
    expect(parseIssueBody(ISSUE_BODY.replace(/<img[^>]*>/, "![shot](https://x/y.png)")).hasProofImage).toBe(true);
  });
});

describe("parseMode", () => {
  it("accepts labels and keys in any case", () => {
    expect(parseMode("Softcore")).toBe("softcore");
    expect(parseMode("HC SSF")).toBe("hcssf");
    expect(parseMode("hcssf")).toBe("hcssf");
    expect(parseMode("ssf")).toBe("ssf");
    expect(parseMode("ruthless")).toBe("");
  });
});

describe("site form", () => {
  it("buildFormData sends the form name, every field, an empty honeypot and the screenshot", async () => {
    const shot = new Blob(["png"], { type: "image/png" });
    const body = buildFormData(submission(), shot, "card.png");
    expect(body.get("form-name")).toBe(FORM_NAME);
    for (const [key, value] of Object.entries(formFields(submission()))) expect(body.get(key)).toBe(value);
    expect(body.get(HONEYPOT)).toBe("");
    const file = body.get(FORM_FILE) as File;
    expect(file.name).toBe("card.png");
    expect(await file.text()).toBe("png");
  });

  it("buildFormData works without a screenshot", () => {
    expect(buildFormData(submission(), null).has(FORM_FILE)).toBe(false);
  });

  // What the Netlify API returns for a submission of our form
  const apiData = (over: Record<string, unknown> = {}) => ({
    ...formFields(submission()),
    [FORM_FILE]: { filename: "card.png", type: "image/png", size: 1234, url: "https://files.netlify.com/x/card.png" },
    ip: "203.0.113.1",
    user_agent: "Mozilla/5.0",
    ...over,
  });

  it("parseFormData reads back what the page sent", () => {
    const { submission: s, imageUrl } = parseFormData(apiData());
    expect(s).toEqual(submission());
    expect(imageUrl).toBe("https://files.netlify.com/x/card.png");
  });

  it("parseFormData accepts a plain url for the file and ignores non-https or missing files", () => {
    expect(parseFormData(apiData({ [FORM_FILE]: "https://x/y.png" })).imageUrl).toBe("https://x/y.png");
    expect(parseFormData(apiData({ [FORM_FILE]: "http://x/y.png" })).imageUrl).toBe("");
    expect(parseFormData(apiData({ [FORM_FILE]: null })).imageUrl).toBe("");
    expect(parseFormData({}).submission).toMatchObject({ player: "", level: null, mode: "" });
  });

  it("parseFormData normalises typed class names and trims", () => {
    const { submission: s } = parseFormData(apiData({ class: " huntress ", ascendancy: "spirit walker", level: "39 " }));
    expect(s).toMatchObject({ class: "Huntress", ascendancy: "Spirit Walker", level: 39 });
  });
});

describe("parseDiscordText", () => {
  it("reads back discordText", () => {
    const s = submission({ pobLink: "https://pobb.in/x" });
    expect(parseDiscordText(discordText(s))).toEqual(s);
  });

  it("reads back any valid submission (property)", () => {
    const name = fc.stringMatching(/^[A-Za-z_]{3,20}$/);
    const classAsc = fc.constantFrom(
      ...Object.entries(CLASSES).flatMap(([c, ascs]) => [[c, ""], ...ascs.map((a) => [c, a])]),
    );
    fc.assert(
      fc.property(
        name,
        name,
        classAsc,
        fc.integer({ min: 1, max: 100 }),
        fc.constantFrom(...MODES),
        fc.constantFrom("", "https://pobb.in/abc"),
        (player, character, [cls, asc], level, mode, pobLink) => {
          const s = submission({ player, character, class: cls, ascendancy: asc, level, mode, pobLink });
          expect(parseDiscordText(discordText(s))).toEqual(s);
        },
      ),
    );
  });

  it("tolerates Discord quoting, bold and extra chat", () => {
    const text = [
      "hey here's mine!",
      "> **Player:** Hexfist",
      "> **Character:** TheHoundHunter",
      "> **Class / Ascendancy:** Huntress",
      "> **Level:** 92",
      "> **League:** Forbidden Rites (HC SSF)",
    ].join("\n");
    expect(parseDiscordText(text)).toMatchObject({
      player: "Hexfist",
      class: "Huntress",
      ascendancy: "",
      level: 92,
      mode: "hcssf",
      league: "Forbidden Rites",
      levelReachedAt: "",
    });
  });

  it("reads the page's template", () => {
    const template = [
      "Player: YourDiscordName",
      "Character: YourCharacterName",
      "Class / Ascendancy: Witch / Infernalist",
      "Level: 94 (reached on 2026-12-20)",
      "League: Forbidden Rites (Softcore)",
      "PoB link: https://pobb.in/abc",
    ].join("\n");
    expect(missingFields(parseDiscordText(template))).toEqual([]);
  });
});

describe("screenshot files", () => {
  it("imageExt prefers the content type, then the name", () => {
    expect(imageExt("image/png")).toBe("png");
    expect(imageExt("image/jpeg; charset=binary")).toBe("jpg");
    expect(imageExt("application/octet-stream", "/a/card.JPEG?x=1")).toBe("jpg");
    expect(imageExt("", "shot.webp")).toBe("webp");
    expect(imageExt("text/html", "page.html")).toBeNull();
  });

  it("proofPath gives a path the leaderboard accepts", () => {
    const p = proofPath("thehoundhunter-huntress", 39, "png");
    expect(p).toBe("/leaderboard/proofs/thehoundhunter-huntress-39.png");
    expect(isProofPath(p)).toBe(true);
  });
});
