// Pure leaderboard logic: validation, ranking, filtering. No fs, no Vue.
// The data source (JSON files now, a backend later) only has to produce League objects.

export const MODES = ["softcore", "hardcore", "ssf", "hcssf"] as const;
export type Mode = (typeof MODES)[number];

export const MODE_LABEL: Record<Mode, string> = {
  softcore: "Softcore",
  hardcore: "Hardcore",
  ssf: "SSF",
  hcssf: "HC SSF",
};

// Classes and ascendancies as of the 1.0 release (source: poe2wiki.net).
// Update at each league start; entries with an unknown ascendancy fail the build.
export const CLASSES: Record<string, readonly string[]> = {
  Warrior: ["Titan", "Warbringer", "Smith of Kitava"],
  Ranger: ["Deadeye", "Pathfinder"],
  Huntress: ["Ritualist", "Amazon", "Spirit Walker"],
  Witch: ["Infernalist", "Blood Mage", "Lich", "Abyssal Lich"],
  Sorceress: ["Stormweaver", "Chronomancer", "Disciple of Varashta"],
  Mercenary: ["Witchhunter", "Gemling Legionnaire", "Tactician"],
  Monk: ["Invoker", "Acolyte of Chayula", "Martial Artist"],
  Druid: ["Shaman", "Oracle"],
  Duelist: ["Master-at-Arms", "Knight"],
  Shadow: ["Assassin", "Infiltrator"],
};

export interface Milestones {
  level90?: string;
  firstPinnacle?: string;
}

export interface Entry {
  id: string;
  player: string;
  character: string;
  class: string;
  ascendancy?: string;
  level: number;
  levelReachedAt: string;
  mode: Mode;
  pobLink?: string;
  image?: string; // proof screenshot, shown as the row's thumbnail
  updatedAt: string;
  milestones?: Milestones;
}

export interface League {
  league: string;
  status: "active" | "archived";
  startedAt: string;
  sample?: boolean; // shows a "sample data" banner
  entries: Entry[];
}

export interface RankedEntry extends Entry {
  rank: number;
}

// ---------- validation ----------

const ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const LEAGUE_KEYS = ["league", "status", "startedAt", "sample", "entries"];
const ENTRY_KEYS = [
  "id", "player", "character", "class", "ascendancy", "level", "levelReachedAt",
  "mode", "pobLink", "image", "updatedAt", "milestones",
];
const MILESTONE_KEYS = ["level90", "firstPinnacle"];

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
}

function isHttpsUrl(value: unknown): boolean {
  if (typeof value !== "string") return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

// Screenshots saved in the site by leaderboard:add (public/leaderboard/proofs/)
export const PROOF_DIR = "/leaderboard/proofs/";
const PROOF_RE = /^\/leaderboard\/proofs\/[a-z0-9-]+\.(png|jpe?g|webp)$/;

export const isProofPath = (value: unknown): value is string => typeof value === "string" && PROOF_RE.test(value);

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const isText = (v: unknown, max = 40): v is string =>
  typeof v === "string" && v.trim().length > 0 && v.length <= max;

function unknownKeys(obj: Record<string, unknown>, allowed: string[]): string[] {
  return Object.keys(obj).filter((k) => !allowed.includes(k));
}

// Returns a list of readable errors; empty means the league is valid.
export function validateLeague(raw: unknown, file: string): string[] {
  const errors: string[] = [];
  const err = (where: string, msg: string) => errors.push(`${file}: ${where}: ${msg}`);

  if (!isObject(raw)) return [`${file}: must be a JSON object`];

  for (const k of unknownKeys(raw, LEAGUE_KEYS)) err(k, "unknown field");
  if (!isText(raw.league, 60)) err("league", "required text (max 60 chars)");
  if (raw.status !== "active" && raw.status !== "archived") err("status", 'must be "active" or "archived"');
  if (!isIsoDate(raw.startedAt)) err("startedAt", "must be a date like 2026-12-11");
  if (raw.sample !== undefined && typeof raw.sample !== "boolean") err("sample", "must be true or false");
  if (!Array.isArray(raw.entries)) {
    err("entries", "must be a list");
    return errors;
  }

  const startedAt = isIsoDate(raw.startedAt) ? raw.startedAt : null;
  const ids = new Set<string>();

  raw.entries.forEach((e: unknown, i: number) => {
    const label = isObject(e) && typeof e.id === "string" ? `entries[${i}] (${e.id})` : `entries[${i}]`;
    const bad = (field: string, msg: string) => err(`${label}.${field}`, msg);

    if (!isObject(e)) {
      err(label, "must be an object");
      return;
    }

    for (const k of unknownKeys(e, ENTRY_KEYS)) bad(k, "unknown field");

    if (typeof e.id !== "string" || !ID_RE.test(e.id)) bad("id", "required, kebab-case (e.g. hexfist-witch)");
    else if (ids.has(e.id)) bad("id", "duplicate id");
    else ids.add(e.id);

    if (!isText(e.player)) bad("player", "required text (max 40 chars)");
    if (!isText(e.character)) bad("character", "required text (max 40 chars)");

    const ascendancies = typeof e.class === "string" ? CLASSES[e.class] : undefined;
    if (!ascendancies) bad("class", `must be one of: ${Object.keys(CLASSES).join(", ")}`);
    else if (e.ascendancy !== undefined && !ascendancies.includes(e.ascendancy as string)) {
      bad("ascendancy", `must be one of: ${ascendancies.join(", ")} (or left out)`);
    }

    if (!Number.isInteger(e.level) || (e.level as number) < 1 || (e.level as number) > 100) {
      bad("level", "must be a whole number from 1 to 100");
    }
    if (!MODES.includes(e.mode as Mode)) bad("mode", `must be one of: ${MODES.join(", ")}`);
    if (e.pobLink !== undefined && !isHttpsUrl(e.pobLink)) bad("pobLink", "must be an https:// link");
    if (e.image !== undefined && !isHttpsUrl(e.image) && !isProofPath(e.image)) {
      bad("image", `must be an https:// link or a file in ${PROOF_DIR}`);
    }

    const dateField = (field: string, value: unknown, required: boolean) => {
      if (value === undefined && !required) return;
      if (!isIsoDate(value)) bad(field, "must be a date like 2026-12-11");
      else if (startedAt && value < startedAt) bad(field, `can't be before the league start (${startedAt})`);
    };
    dateField("levelReachedAt", e.levelReachedAt, true);
    dateField("updatedAt", e.updatedAt, true);
    if (isIsoDate(e.levelReachedAt) && isIsoDate(e.updatedAt) && e.levelReachedAt > e.updatedAt) {
      bad("levelReachedAt", "can't be after updatedAt");
    }

    if (e.milestones !== undefined) {
      if (!isObject(e.milestones)) bad("milestones", "must be an object");
      else {
        for (const k of unknownKeys(e.milestones, MILESTONE_KEYS)) bad(`milestones.${k}`, "unknown milestone");
        for (const k of MILESTONE_KEYS) dateField(`milestones.${k}`, e.milestones[k], false);
      }
    }
  });

  return errors;
}

// Validates every file and returns leagues (active first, then newest), or throws with all errors.
export function parseLeagues(files: { name: string; text: string }[]): League[] {
  const errors: string[] = [];
  const leagues: League[] = [];

  for (const { name, text } of files) {
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch (e) {
      errors.push(`${name}: invalid JSON (${(e as Error).message})`);
      continue;
    }
    const fileErrors = validateLeague(raw, name);
    if (fileErrors.length) errors.push(...fileErrors);
    else leagues.push(raw as League);
  }

  const names = new Set<string>();
  for (const l of leagues) {
    if (names.has(l.league)) errors.push(`league "${l.league}" appears in more than one file`);
    names.add(l.league);
  }

  if (errors.length) {
    throw new Error(`Leaderboard data is invalid:\n  - ${errors.join("\n  - ")}`);
  }

  return leagues.sort(
    (a, b) =>
      Number(b.status === "active") - Number(a.status === "active") || b.startedAt.localeCompare(a.startedAt),
  );
}

// ---------- ranking and filtering ----------

// Level (high first), then who reached it first. Exact ties share a rank: 1, 1, 3.
export function rankEntries(entries: Entry[]): RankedEntry[] {
  const sorted = [...entries].sort(
    (a, b) =>
      b.level - a.level ||
      a.levelReachedAt.localeCompare(b.levelReachedAt) ||
      a.character.localeCompare(b.character),
  );
  const ranked: RankedEntry[] = [];
  sorted.forEach((e, i) => {
    const prev = ranked[i - 1];
    const tied = prev && prev.level === e.level && prev.levelReachedAt === e.levelReachedAt;
    ranked.push({ ...e, rank: tied ? prev.rank : i + 1 });
  });
  return ranked;
}

export interface Filters {
  mode?: Mode | "";
  class?: string;
}

export function filterEntries(entries: Entry[], filters: Filters): Entry[] {
  return entries.filter(
    (e) => (!filters.mode || e.mode === filters.mode) && (!filters.class || e.class === filters.class),
  );
}

export function lastUpdated(league: League): string | null {
  return league.entries.reduce<string | null>((max, e) => (!max || e.updatedAt > max ? e.updatedAt : max), null);
}

export function classLabel(e: Pick<Entry, "class" | "ascendancy">): string {
  return e.ascendancy ? `${e.ascendancy} (${e.class})` : e.class;
}

// ---------- editing (maintainer tooling) ----------

export interface UpsertResult {
  league: League; // new league object; the input is not modified
  action: "added" | "updated" | "unchanged";
  entry: Entry; // the entry as saved
  before?: Entry; // previous version, when updated or unchanged
  warnings: string[];
}

const sameEntry = (a: Entry, b: Entry) =>
  JSON.stringify({ ...a, updatedAt: "" }) === JSON.stringify({ ...b, updatedAt: "" });

// Adds a submission, or updates the existing entry for the same character (names are unique in-game).
// On update: keeps the id and milestones, keeps the PoB link if none was sent, and keeps the
// earlier levelReachedAt when the level hasn't changed. A new screenshot replaces the image.
export function upsertEntry(league: League, incoming: Entry): UpsertResult {
  const warnings: string[] = [];
  const index = league.entries.findIndex((e) => e.character.toLowerCase() === incoming.character.toLowerCase());

  if (index === -1) {
    // Keep ids unique even if two names slugify the same way
    const ids = new Set(league.entries.map((e) => e.id));
    let id = incoming.id;
    for (let n = 2; ids.has(id); n++) id = `${incoming.id}-${n}`;
    const entry = { ...incoming, id };
    return { league: { ...league, entries: [...league.entries, entry] }, action: "added", entry, warnings };
  }

  const before = league.entries[index];
  if (before.player !== incoming.player) {
    warnings.push(`Player changes from "${before.player}" to "${incoming.player}". Is this the same person?`);
  }
  if (incoming.level < before.level) {
    warnings.push(`Level goes down from ${before.level} to ${incoming.level}.`);
  }
  if (before.class !== incoming.class) {
    warnings.push(`Class changes from ${before.class} to ${incoming.class}, which isn't possible in-game.`);
  }

  const entry: Entry = {
    ...before,
    player: incoming.player,
    class: incoming.class,
    ...(incoming.ascendancy || before.ascendancy ? { ascendancy: incoming.ascendancy ?? before.ascendancy } : {}),
    level: incoming.level,
    levelReachedAt:
      incoming.level === before.level && before.levelReachedAt < incoming.levelReachedAt
        ? before.levelReachedAt
        : incoming.levelReachedAt,
    mode: incoming.mode,
    ...(incoming.pobLink || before.pobLink ? { pobLink: incoming.pobLink ?? before.pobLink } : {}),
    ...(incoming.image || before.image ? { image: incoming.image ?? before.image } : {}),
    updatedAt: incoming.updatedAt,
  };

  if (sameEntry(entry, before)) {
    return { league, action: "unchanged", entry: before, before, warnings };
  }
  const entries = [...league.entries];
  entries[index] = entry;
  return { league: { ...league, entries }, action: "updated", entry, before, warnings };
}

// Letters and digits only, lowercase: "Forbidden  Rites!" -> "forbiddenrites"
const leagueKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row.push(Math.min(prev.at(j)! + 1, row.at(j - 1)! + 1, prev.at(j - 1)! + (a[i - 1] === b[j - 1] ? 0 : 1)));
    }
    prev = row;
  }
  return prev.at(b.length)!;
}

// Matches a league by name, ignoring case, spacing and punctuation. Falls back to the one
// closest name when a typed or misread name is a few letters off ("Forbidden Rights");
// `exact: false` tells the caller to warn. Ties or nothing close enough: no match.
export function findLeagueByName<T extends { league: League }>(
  leagues: T[],
  name: string,
): { match: T; exact: boolean } | undefined {
  const key = leagueKey(name);
  if (!key) return undefined;
  const exact = leagues.find((l) => leagueKey(l.league.league) === key);
  if (exact) return { match: exact, exact: true };

  const scored = leagues
    .map((l) => ({ l, d: editDistance(key, leagueKey(l.league.league)) }))
    .sort((a, b) => a.d - b.d);
  const best = scored.at(0);
  const limit = Math.max(2, Math.floor(key.length / 5));
  if (!best || best.d > limit || scored.at(1)?.d === best.d) return undefined;
  return { match: best.l, exact: false };
}
