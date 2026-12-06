// Pure submission logic: read OCR text from a character card, build the outputs.
// No OCR engine and no Vue here, so it can be tested with plain strings.

import { CLASSES, MODES, MODE_LABEL, type Entry, type Mode } from "./leaderboard";

export interface CardFields {
  character: string;
  level: number | null;
  class: string;
  ascendancy: string;
  league: string;
}

export interface Submission extends CardFields {
  player: string;
  mode: Mode | "";
  levelReachedAt: string;
  pobLink: string;
  image?: string; // proof screenshot: a URL, or a site path once saved by leaderboard:add
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

// Matches a class or ascendancy name, ignoring case, spaces and punctuation.
// Returns {} when nothing matches.
export function resolveClass(text: string): { class?: string; ascendancy?: string } {
  const key = norm(text);
  if (!key) return {};
  for (const [cls, ascendancies] of Object.entries(CLASSES)) {
    if (norm(cls) === key) return { class: cls };
    const asc = ascendancies.find((a) => norm(a) === key);
    if (asc) return { class: cls, ascendancy: asc };
  }
  return {};
}

// Tries the longest word run first, so OCR noise after the name ("Spirit Walker 4") is ignored
function findClassIn(words: string[]): { class?: string; ascendancy?: string } {
  for (let len = Math.min(words.length, 4); len > 0; len--) {
    for (let start = 0; start + len <= words.length; start++) {
      const hit = resolveClass(words.slice(start, start + len).join(" "));
      if (hit.class) return hit;
    }
  }
  return {};
}

// Reads the "Name / Level N Ascendancy / League" card. Anchors on the "Level N" line,
// so extra text from a full screenshot above or below doesn't matter.
export function parseCardText(text: string): CardFields {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const at = lines.findIndex((l) => /\blevel\s+\d{1,3}\b/i.test(l));
  const result: CardFields = { character: "", level: null, class: "", ascendancy: "", league: "" };
  if (at === -1) return result;

  const levelMatch = /\blevel\s+(\d{1,3})\b(.*)$/i.exec(lines[at])!;
  const level = Number(levelMatch[1]);
  if (level >= 1 && level <= 100) result.level = level;

  const found = findClassIn(levelMatch[2].split(/[^A-Za-z'-]+/).filter(Boolean));
  result.class = found.class ?? "";
  result.ascendancy = found.ascendancy ?? "";

  // Character names: letters and underscores. Pick the longest token on the line above.
  const nameTokens = (lines[at - 1] ?? "").match(/[A-Za-z_]{3,23}/g) ?? [];
  result.character = nameTokens.sort((a, b) => b.length - a.length)[0] ?? "";

  // League: the trailing run of capitalised words, dropping OCR junk in front ("£ 7, Forbidden Rites").
  // Leading 1-2 letter words are portrait noise ("LA Forbidden Rites"), except the HC prefix.
  const leagueLine = lines[at + 1] ?? "";
  const words = (/((?:[A-Z][A-Za-z'’-]*\s*)+)$/.exec(leagueLine)?.[1] ?? "").split(/\s+/).filter(Boolean);
  while (words.length > 1 && words[0].length <= 2 && words[0] !== "HC") words.shift();
  result.league = words.join(" ");

  return result;
}

// Fields that still need the member's attention before submitting
export function missingFields(s: Submission): string[] {
  const missing: string[] = [];
  if (!s.player.trim()) missing.push("Player");
  if (!s.character.trim()) missing.push("Character");
  if (!s.class) missing.push("Class");
  if (!s.level || s.level < 1 || s.level > 100) missing.push("Level");
  if (!s.mode) missing.push("League type");
  if (!s.league.trim()) missing.push("League");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.levelReachedAt)) missing.push("Date reached");
  return missing;
}

// Field names shared by the GitHub issue form (field ids) and the Netlify form (input names)
export function formFields(s: Submission): Record<string, string> {
  return {
    player: s.player,
    character: s.character,
    class: s.class,
    ascendancy: s.ascendancy,
    level: String(s.level ?? ""),
    "level-reached": s.levelReachedAt,
    mode: s.mode ? MODE_LABEL[s.mode] : "",
    league: s.league,
    pob: s.pobLink,
  };
}

const ISSUES_URL = "https://github.com/json-cam/CD-POE2-guild-wiki/issues/new";

export const submissionTitle = (s: Submission) =>
  `${s.character} (${s.ascendancy || s.class}, level ${s.level})`;

// Pre-fills .github/ISSUE_TEMPLATE/leaderboard.yml (keys are the form field ids)
export function issueUrl(s: Submission): string {
  const params = new URLSearchParams({
    template: "leaderboard.yml",
    title: `[Leaderboard] ${submissionTitle(s)}`,
    ...formFields(s),
  });
  return `${ISSUES_URL}?${params}`;
}

// The Netlify form (public/forms/leaderboard.html declares it so Netlify detects it at deploy)
export const FORM_NAME = "leaderboard";
export const FORM_FILE = "screenshot";
export const HONEYPOT = "bot-field";

export function discordText(s: Submission): string {
  return [
    `Player: ${s.player}`,
    `Character: ${s.character}`,
    `Class / Ascendancy: ${s.class}${s.ascendancy ? ` / ${s.ascendancy}` : ""}`,
    `Level: ${s.level} (reached on ${s.levelReachedAt})`,
    `League: ${s.league} (${s.mode ? MODE_LABEL[s.mode] : "?"})`,
    s.pobLink ? `PoB link: ${s.pobLink}` : "",
    "+ screenshot attached",
  ]
    .filter(Boolean)
    .join("\n");
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// The JSON entry a maintainer pastes into data/leaderboard/<league>.json
export function toEntry(s: Submission, today: string): Entry {
  return {
    id: slugify(`${s.character}-${s.class}`) || "character",
    player: s.player.trim(),
    character: s.character.trim(),
    class: s.class,
    ...(s.ascendancy ? { ascendancy: s.ascendancy } : {}),
    level: s.level ?? 0,
    levelReachedAt: s.levelReachedAt,
    mode: s.mode as Mode,
    ...(s.pobLink.trim() ? { pobLink: s.pobLink.trim() } : {}),
    ...(s.image ? { image: s.image } : {}),
    updatedAt: today,
  };
}

// ---------- reading a submitted issue back ----------

// Accepts the label ("HC SSF") or the key ("hcssf"), any case and spacing
export function parseMode(text: string): Mode | "" {
  const key = norm(text);
  return MODES.find((m) => norm(m) === key || norm(MODE_LABEL[m]) === key) ?? "";
}

export interface IssueSubmission {
  submission: Submission;
  hasProofImage: boolean;
}

// First image in a field: an <img src> (GitHub's upload format) or a markdown image
function firstImageUrl(text: string): string {
  const url = /<img\b[^>]*\bsrc="([^"]+)"/i.exec(text)?.[1] ?? /!\[[^\]]*\]\((\S+?)\)/.exec(text)?.[1] ?? "";
  return /^https:\/\//.test(url) ? url : "";
}

// Turns typed text into a Submission. Class and ascendancy are free text in the issue form:
// known names are normalised, the rest is kept as typed so validation can report it.
function fromText(f: {
  player: string;
  character: string;
  class: string;
  ascendancy: string;
  level: string;
  mode: string;
  league: string;
  levelReachedAt: string;
  pobLink: string;
}): Submission {
  const level = /\d+/.exec(f.level)?.[0];
  return {
    player: f.player.trim(),
    character: f.character.trim(),
    class: resolveClass(f.class).class ?? f.class.trim(),
    ascendancy: f.ascendancy.trim() ? (resolveClass(f.ascendancy).ascendancy ?? f.ascendancy.trim()) : "",
    level: level ? Number(level) : null,
    mode: parseMode(f.mode),
    league: f.league.trim(),
    levelReachedAt: f.levelReachedAt.trim(),
    pobLink: f.pobLink.trim(),
  };
}

// Reads the body GitHub renders from .github/ISSUE_TEMPLATE/leaderboard.yml
// ("### <field label>" headings). Values are kept as typed: validation reports problems.
export function parseIssueBody(body: string): IssueSubmission {
  const fields: Record<string, string> = {};
  for (const m of body.replace(/\r\n/g, "\n").matchAll(/^### (.+)\n([\s\S]*?)(?=^### |(?![\s\S]))/gm)) {
    const value = m[2].trim();
    fields[m[1].trim().toLowerCase()] = value === "_No response_" ? "" : value;
  }
  const get = (label: string) => Object.entries(fields).find(([k]) => k.startsWith(label))?.[1] ?? "";

  return {
    submission: {
      ...fromText({
        player: get("player"),
        character: get("character"),
        class: get("class"),
        ascendancy: get("ascendancy"),
        level: get("level"),
        mode: get("league type"),
        league: get("league name"),
        levelReachedAt: get("date"),
        pobLink: get("pob"),
      }),
      image: firstImageUrl(get("proof")),
    },
    hasProofImage: /<img\b|!\[[^\]]*\]\(/i.test(get("proof")),
  };
}

// ---------- reading a Netlify form submission back ----------

export interface FormSubmission {
  submission: Submission;
  imageUrl: string; // uploaded screenshot, "" if none
}

// `data` is the submission's data object from the Netlify API: one key per input name.
// A file input is an object with a url (older responses use a plain url string).
export function parseFormData(data: Record<string, unknown>): FormSubmission {
  const get = (key: string) => (typeof data[key] === "string" ? (data[key] as string) : "");
  const file = data[FORM_FILE];
  const url = typeof file === "string" ? file : ((file as { url?: unknown } | null)?.url ?? "");
  return {
    submission: fromText({
      player: get("player"),
      character: get("character"),
      class: get("class"),
      ascendancy: get("ascendancy"),
      level: get("level"),
      mode: get("mode"),
      league: get("league"),
      levelReachedAt: get("level-reached"),
      pobLink: get("pob"),
    }),
    imageUrl: typeof url === "string" && /^https:\/\//.test(url) ? url : "",
  };
}

// ---------- reading a Discord message back ----------

// Reads the text from "Copy for Discord" (see discordText). Tolerates Discord quoting and bold.
export function parseDiscordText(text: string): Submission {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/^>\s*/, "").replace(/\*\*/g, "").trim());
  const get = (label: string) =>
    lines.find((l) => l.toLowerCase().startsWith(`${label.toLowerCase()}:`))?.slice(label.length + 1).trim() ?? "";

  const [cls = "", asc = ""] = get("Class / Ascendancy").split("/").map((p) => p.trim());
  const level = /^(\d+)(?:\s*\(reached on\s*(\d{4}-\d{2}-\d{2})\))?/i.exec(get("Level"));
  const league = /^(.*?)\s*(?:\(([^)]*)\))?$/.exec(get("League"));

  return fromText({
    player: get("Player"),
    character: get("Character"),
    class: cls,
    ascendancy: asc,
    level: level?.[1] ?? "",
    mode: league?.[2] ?? "",
    league: league?.[1] ?? "",
    levelReachedAt: level?.[2] ?? "",
    pobLink: get("PoB link"),
  });
}

// ---------- screenshots saved in the site ----------

const IMAGE_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

// File extension from a content type, falling back to the file name or URL; null if not an image we keep
export function imageExt(contentType: string, name = ""): string | null {
  const byType = IMAGE_TYPES[contentType.split(";")[0].trim().toLowerCase()];
  if (byType) return byType;
  const ext = /\.(png|jpe?g|webp)(?:$|[?#])/i.exec(name)?.[1]?.toLowerCase();
  return ext ? ext.replace("jpeg", "jpg") : null;
}

// Site path for an entry's screenshot. The level is in the name so a new screenshot
// gets a new URL (browsers don't show a cached old one).
export const proofPath = (entryId: string, level: number, ext: string) =>
  `/leaderboard/proofs/${entryId}-${level}.${ext}`;

// ---------- sending to the Netlify form ----------

// Netlify rejects requests over 8 MB; leave room for the text fields
export const MAX_UPLOAD_BYTES = 7.5 * 1024 * 1024;

// Body for a POST to "/" (Netlify routes it by form-name). The honeypot stays empty for people.
export function buildFormData(s: Submission, screenshot: Blob | null, fileName = "screenshot.png"): FormData {
  const body = new FormData();
  body.append("form-name", FORM_NAME);
  for (const [key, value] of Object.entries(formFields(s))) body.append(key, value);
  body.append(HONEYPOT, "");
  if (screenshot) body.append(FORM_FILE, new File([screenshot], fileName, { type: screenshot.type }));
  return body;
}
