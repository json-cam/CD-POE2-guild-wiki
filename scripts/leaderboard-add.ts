// Adds or updates a leaderboard entry from a submission issue.
//
//   bun run leaderboard:add <issue-number> [--league <file>] [--dry-run] [--yes]
//
// Reads the issue with the GitHub CLI (`gh`), finds the league file by the league name in the
// issue (or --league), validates the whole league like the build does, shows the change and
// asks before saving. --yes skips the question (for automation); --dry-run never saves.

import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { classLabel, findLeagueByName, rankEntries, upsertEntry, validateLeague, type League } from "../.vitepress/theme/leaderboard";
import { missingFields, parseIssueBody, toEntry } from "../.vitepress/theme/submission";
import { localIsoDate } from "../.vitepress/theme/dates";

const root = path.join(import.meta.dirname, "..");
const dataDir = path.join(root, "data", "leaderboard");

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
const issueNumber = args.find((a) => /^\d+$/.test(a));
if (!issueNumber) fail("Usage: bun run leaderboard:add <issue-number> [--league <file>] [--dry-run] [--yes]");
const dryRun = flag("--dry-run");

// ---------- issue ----------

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

console.log(`Issue #${issue.number}: ${issue.title}\n${issue.url}\n`);

const warnings: string[] = [];
if (!issue.labels.some((l) => l.name === "leaderboard")) warnings.push("Issue has no `leaderboard` label.");
if (issue.state !== "OPEN") warnings.push(`Issue is ${issue.state.toLowerCase()}.`);

const { submission, hasProofImage } = parseIssueBody(issue.body);
if (!hasProofImage) warnings.push("No screenshot found under Proof.");

const missing = missingFields(submission);
if (missing.length) fail(`Issue is missing: ${missing.join(", ")}. Ask the member to edit the issue.`);

// ---------- league file ----------

const files = readdirSync(dataDir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => path.join(dataDir, f));
const leagues = files.map((file) => ({ file, league: JSON.parse(readFileSync(file, "utf8")) as League }));

const leagueOption = option("--league");
const target = leagueOption
  ? leagues.find((l) => path.resolve(l.file) === path.resolve(root, leagueOption) || path.resolve(l.file) === path.resolve(leagueOption))
  : findLeagueByName(leagues, submission.league);

if (!target) {
  const known = leagues.map((l) => `  ${path.relative(root, l.file)}  ("${l.league.league}")`).join("\n");
  fail(
    leagueOption
      ? `League file not found: ${leagueOption}`
      : `No league file for "${submission.league}". Existing leagues:\n${known}\n` +
          `Create data/leaderboard/<league>.json first, or pass --league <file>.`,
  );
}
if (target.league.status === "archived") warnings.push(`"${target.league.league}" is archived.`);

// ---------- change ----------

const result = upsertEntry(target.league, toEntry(submission, localIsoDate()));
warnings.push(...result.warnings);

const relFile = path.relative(root, target.file);
const errors = validateLeague(result.league, relFile);
if (errors.length) fail(`The entry doesn't pass validation:\n  - ${errors.join("\n  - ")}`);

const show = (label: string, e: object) => console.log(`${label}\n${JSON.stringify(e, null, 2)}\n`);
if (result.action === "unchanged") {
  console.log(`No change: ${result.entry.character} is already up to date in ${relFile}.`);
  process.exit(0);
}
if (result.before) show("Before:", result.before);
show(result.action === "added" ? `New entry for ${relFile}:` : "After:", result.entry);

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

writeFileSync(target.file, `${JSON.stringify(result.league, null, 2)}\n`);
const verb = result.action === "added" ? "add" : "update";
console.log(`\n✓ Saved ${relFile}. Suggested commit:\n`);
console.log(
  `  git add ${relFile} && git commit -m "Leaderboard: ${verb} ${result.entry.character} ` +
    `(${classLabel(result.entry)}, level ${result.entry.level})" -m "Closes #${issue.number}"`,
);
