// Adds or updates a leaderboard entry from a submission.
//
//   bun run leaderboard:add --netlify                     list site form submissions
//   bun run leaderboard:add --netlify <number>            add site form submission <number>
//   bun run leaderboard:add --discord --image <file|url>  add the Discord message on the clipboard
//   bun run leaderboard:add <issue-number>                add a GitHub submission issue
//
// Options: --league <file>  pick the league file instead of matching the league name
//          --message <file> read the Discord message from a file instead of the clipboard
//          --dry-run        show the change, save nothing
//          --yes            save without asking (for automation)
//
// Site form submissions need a Netlify personal access token in NETLIFY_AUTH_TOKEN
// (Netlify: User settings > Applications > Personal access tokens). NETLIFY_SITE overrides the site.
// Screenshots from the site form and Discord are saved into public/leaderboard/proofs/,
// because their links expire or need a login. GitHub issue screenshots stay as links.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import {
  classLabel, findLeagueByName, isProofPath, rankEntries, upsertEntry, validateLeague, type League,
} from "../.vitepress/theme/leaderboard";
import {
  FORM_NAME, imageExt, missingFields, parseDiscordText, parseFormData, parseIssueBody, proofPath, submissionTitle,
  toEntry, type Submission,
} from "../.vitepress/theme/submission";
import { localIsoDate } from "../.vitepress/theme/dates";

const root = path.join(import.meta.dirname, "..");
const dataDir = path.join(root, "data", "leaderboard");
const publicDir = path.join(root, "public");
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

function fail(message: string): never {
  console.error(`✗ ${message}`);
  process.exit(1);
}

// ---------- arguments ----------

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const option = (name: string) => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};
const number = args.find((a, i) => /^\d+$/.test(a) && !["--league", "--message", "--image"].includes(args[i - 1]));
const dryRun = flag("--dry-run");

const USAGE =
  "Usage:\n" +
  "  bun run leaderboard:add --netlify [<number>]\n" +
  "  bun run leaderboard:add --discord --image <file|url> [--message <file>]\n" +
  "  bun run leaderboard:add <issue-number>\n" +
  "Options: --league <file> --dry-run --yes";

// What each source gives us
interface Source {
  label: string; // shown at the top, e.g. "Issue #9: ..."
  submission: Submission;
  image: { url?: string; file?: string } | null; // screenshot to save into the site
  warnings: string[];
  commitTrailer?: string; // e.g. "Closes #9"
}

// ---------- GitHub issue ----------

function fromIssue(issueNumber: string): Source {
  let issue: { number: number; title: string; body: string; state: string; url: string; labels: { name: string }[] };
  try {
    const json = execFileSync("gh", ["issue", "view", issueNumber, "--json", "number,title,body,state,url,labels"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    issue = JSON.parse(json);
  } catch (e) {
    fail(`Couldn't read issue #${issueNumber} with gh: ${(e as { stderr?: string }).stderr?.trim() || e}`);
  }

  const warnings: string[] = [];
  if (!issue.labels.some((l) => l.name === "leaderboard")) warnings.push("Issue has no `leaderboard` label.");
  if (issue.state !== "OPEN") warnings.push(`Issue is ${issue.state.toLowerCase()}.`);
  const { submission, hasProofImage } = parseIssueBody(issue.body);
  if (!hasProofImage) warnings.push("No screenshot found under Proof.");

  return {
    label: `Issue #${issue.number}: ${issue.title}\n${issue.url}`,
    submission,
    image: null, // GitHub attachment links are public and permanent: keep the link
    warnings,
    commitTrailer: `Closes #${issue.number}`,
  };
}

// ---------- Netlify form ----------

const NETLIFY_API = "https://api.netlify.com/api/v1";
const netlifyToken = () =>
  process.env.NETLIFY_AUTH_TOKEN ||
  fail("Set NETLIFY_AUTH_TOKEN to a Netlify personal access token (User settings > Applications).");

interface NetlifySubmission {
  id: string;
  number: number;
  created_at: string;
  data: Record<string, unknown>;
}

async function netlify<T>(endpoint: string): Promise<T> {
  const res = await fetch(`${NETLIFY_API}${endpoint}`, { headers: { Authorization: `Bearer ${netlifyToken()}` } });
  if (!res.ok) fail(`Netlify API ${endpoint} answered ${res.status} ${res.statusText}`);
  return res.json() as Promise<T>;
}

async function netlifySubmissions(): Promise<NetlifySubmission[]> {
  const site = process.env.NETLIFY_SITE || "slightlyovercapped.netlify.app";
  const forms = await netlify<{ id: string; name: string }[]>(`/sites/${site}/forms`);
  const form = forms.find((f) => f.name === FORM_NAME);
  if (!form) fail(`No "${FORM_NAME}" form on ${site} yet. Is form detection on, and has the site been deployed since?`);
  return netlify<NetlifySubmission[]>(`/forms/${form.id}/submissions?per_page=100`);
}

async function listNetlify(): Promise<never> {
  const subs = await netlifySubmissions();
  if (!subs.length) {
    console.log("No site form submissions.");
    process.exit(0);
  }
  console.log("Site form submissions (newest first):\n");
  for (const s of subs) {
    const { submission: sub, imageUrl } = parseFormData(s.data);
    console.log(
      `  ${String(s.number).padStart(4)}  ${s.created_at.slice(0, 10)}  ${submissionTitle(sub)}` +
        `  ${sub.mode || "?"}  by ${sub.player || "?"}${imageUrl ? "" : "  (no screenshot)"}`,
    );
  }
  console.log("\nAdd one with: bun run leaderboard:add --netlify <number>");
  process.exit(0);
}

async function fromNetlify(n: string): Promise<Source> {
  const s = (await netlifySubmissions()).find((x) => String(x.number) === n);
  if (!s) fail(`No site form submission number ${n}. Run with --netlify alone to list them.`);
  const { submission, imageUrl } = parseFormData(s.data);
  return {
    label: `Site form submission ${s.number} (${s.created_at.slice(0, 10)}): ${submissionTitle(submission)}`,
    submission,
    image: imageUrl ? { url: imageUrl } : null,
    warnings: imageUrl ? [] : ["No screenshot was uploaded."],
  };
}

// ---------- Discord message ----------

function fromDiscord(): Source {
  const messageFile = option("--message");
  let text: string;
  try {
    text = messageFile ? readFileSync(messageFile, "utf8") : execFileSync("pbpaste", { encoding: "utf8" });
  } catch {
    fail(messageFile ? `Can't read ${messageFile}` : "Can't read the clipboard (pbpaste). Use --message <file>.");
  }
  const image = option("--image");
  const warnings: string[] = [];
  if (!image) warnings.push("No --image given: the entry will have no screenshot.");
  return {
    label: `Discord message${messageFile ? ` from ${messageFile}` : " from the clipboard"}`,
    submission: parseDiscordText(text),
    image: image ? (/^https:\/\//.test(image) ? { url: image } : { file: image }) : null,
    warnings,
  };
}

// ---------- screenshot ----------

const isNetlifyHost = (url: string) => /(^|\.)netlify\.(com|app)$/.test(new URL(url).hostname);

// Loads the screenshot into memory; checks it's an image we can serve
async function loadImage(image: NonNullable<Source["image"]>): Promise<{ bytes: Buffer; ext: string }> {
  let bytes: Buffer;
  let ext: string | null;
  if (image.file) {
    if (!existsSync(image.file)) fail(`Screenshot not found: ${image.file}`);
    bytes = readFileSync(image.file);
    ext = imageExt("", image.file);
  } else {
    const url = image.url!;
    let res = await fetch(url);
    // Netlify file links may need the token; never send it to other hosts
    if ((res.status === 401 || res.status === 403) && isNetlifyHost(url)) {
      res = await fetch(url, { headers: { Authorization: `Bearer ${netlifyToken()}` } });
    }
    if (!res.ok) fail(`Couldn't download the screenshot (${res.status}): ${url}`);
    bytes = Buffer.from(await res.arrayBuffer());
    ext = imageExt(res.headers.get("content-type") ?? "", new URL(url).pathname);
  }
  if (!ext) fail("The screenshot isn't a PNG, JPEG or WebP image.");
  if (bytes.length > MAX_IMAGE_BYTES) fail(`The screenshot is over ${MAX_IMAGE_BYTES / 1024 / 1024} MB.`);
  return { bytes, ext };
}

// ---------- main ----------

let source: Source;
if (flag("--netlify")) source = number ? await fromNetlify(number) : await listNetlify();
else if (flag("--discord")) source = fromDiscord();
else if (number) source = fromIssue(number);
else fail(USAGE);

console.log(`${source.label}\n`);
const { submission } = source;
const warnings = [...source.warnings];

const missing = missingFields(submission);
if (missing.length) fail(`Submission is missing: ${missing.join(", ")}. Ask the member to send it again.`);

// League file
const files = readdirSync(dataDir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => path.join(dataDir, f));
const leagues = files.map((file) => ({ file, league: JSON.parse(readFileSync(file, "utf8")) as League }));

const leagueOption = option("--league");
const target = leagueOption
  ? leagues.find((l) => path.resolve(l.file) === path.resolve(root, leagueOption) || path.resolve(l.file) === path.resolve(leagueOption))
  : findLeagueByName(leagues, submission.league)?.match;

if (!target) {
  const known = leagues.map((l) => `  ${path.relative(root, l.file)}  ("${l.league.league}")`).join("\n");
  fail(
    leagueOption
      ? `League file not found: ${leagueOption}`
      : `No league file for "${submission.league}". Existing leagues:\n${known}\n` +
          `Create data/leaderboard/<league>.json first, or pass --league <file>.`,
  );
}
if (!leagueOption && !findLeagueByName(leagues, submission.league)?.exact) {
  warnings.push(`League typed as "${submission.league}"; using the closest league, "${target.league.league}".`);
}
if (target.league.status === "archived") warnings.push(`"${target.league.league}" is archived.`);

// Change. The screenshot's file name uses the entry's final id, which upsert decides.
// Members ahead of your timezone can already be on tomorrow's date: accept up to one day ahead
const localToday = localIsoDate();
const tomorrow = localIsoDate(new Date(Date.now() + 86_400_000));
const today =
  submission.levelReachedAt > localToday && submission.levelReachedAt <= tomorrow ? submission.levelReachedAt : localToday;
let result = upsertEntry(target.league, toEntry(submission, today));
const image = source.image ? await loadImage(source.image) : null;
let imagePath: string | null = null;
if (image) {
  imagePath = proofPath(result.entry.id, result.entry.level, image.ext);
  result = upsertEntry(target.league, toEntry({ ...submission, image: imagePath }, today));
}
warnings.push(...result.warnings);

const relFile = path.relative(root, target.file);
const errors = validateLeague(result.league, relFile);
if (errors.length) fail(`The entry doesn't pass validation:\n  - ${errors.join("\n  - ")}`);

const show = (label: string, e: object) => console.log(`${label}\n${JSON.stringify(e, null, 2)}\n`);
if (result.action === "unchanged" && (!imagePath || existsSync(path.join(publicDir, imagePath)))) {
  console.log(`No change: ${result.entry.character} is already up to date in ${relFile}.`);
  process.exit(0);
}
if (result.before) show("Before:", result.before);
show(result.action === "added" ? `New entry for ${relFile}:` : "After:", result.entry);
if (image && imagePath) console.log(`Screenshot: public${imagePath} (${Math.round(image.bytes.length / 1024)} KB)`);

const ranked = rankEntries(result.league.entries.filter((e) => e.mode === result.entry.mode));
const rank = ranked.find((e) => e.id === result.entry.id)?.rank;
console.log(`Rank: #${rank} of ${ranked.length} in ${result.entry.mode} (${classLabel(result.entry)}, level ${result.entry.level})`);
for (const w of warnings) console.log(`⚠ ${w}`);

if (dryRun) {
  console.log("\nDry run: nothing saved.");
  process.exit(0);
}

if (!flag("--yes")) {
  if (!process.stdin.isTTY) fail("Not an interactive terminal: pass --yes to save without asking.");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`\n${result.action === "added" ? "Add" : "Update"} this entry? [y/N] `);
  rl.close();
  if (!/^y(es)?$/i.test(answer.trim())) {
    console.log("Cancelled: nothing saved.");
    process.exit(0);
  }
}

const changed = [relFile];
if (image && imagePath) {
  const file = path.join(publicDir, imagePath);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, image.bytes);
  changed.push(path.relative(root, file));
}
writeFileSync(target.file, `${JSON.stringify(result.league, null, 2)}\n`);

// Remove the replaced screenshot unless another entry still uses it
const old = result.before?.image;
if (old && old !== result.entry.image && isProofPath(old)) {
  const stillUsed = leagues.some((l) => l.file !== target.file && l.league.entries.some((e) => e.image === old));
  const oldFile = path.join(publicDir, old);
  if (!stillUsed && existsSync(oldFile)) {
    unlinkSync(oldFile);
    changed.push(path.relative(root, oldFile));
  }
}

const verb = result.action === "added" ? "add" : "update";
console.log(`\n✓ Saved ${changed.join(", ")}. Suggested commit:\n`);
console.log(
  `  git add ${changed.join(" ")} && git commit -m "Leaderboard: ${verb} ${result.entry.character} ` +
    `(${classLabel(result.entry)}, level ${result.entry.level})"` +
    (source.commitTrailer ? ` -m "${source.commitTrailer}"` : ""),
);
if (flag("--netlify")) console.log("\nOnce it's committed, you can delete the submission in Netlify's Forms tab.");
