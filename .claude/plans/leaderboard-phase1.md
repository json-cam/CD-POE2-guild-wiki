# Guild Leaderboard: Phase 1 Plan

Status: built on branch `leaderboard-phase1` (2026-12-05). The page is live at `/leaderboard/` but hidden (no nav/sidebar link, `search: false`) and shows sample data.

## Decisions (2026-12-05)

- Level board only at launch; race boards later (milestones are already validated).
- Ties: earliest `levelReachedAt` wins; exact ties share a rank (1, 1, 3). Ranks are recomputed after filters.
- One entry per character: alts and multiple modes allowed.
- Default view: all modes, with mode and class filters.
- Hidden with sample data until the 1.0 league starts (2026-12-11). Changed 2026-12-07: made public early on the Forbidden Rites test board, so the guild can try it before 1.0.
- Submissions (2026-12-06): no account needed. The submit page's **Submit** button posts to Netlify Forms (form `leaderboard`, declared in `public/forms/leaderboard.html`; free and unlimited on credit plans, 8 MB per request, honeypot + Akismet). Fallback: "Copy for Discord" text posted with the screenshot. The GitHub issue form stays as an option. PoB link encouraged, not required.
- Screenshots from the site form and Discord are saved into the site (`public/leaderboard/proofs/<id>-<level>.<ext>`): Discord links expire and Netlify file links may need a login. GitHub issue screenshots stay as links.
- Screenshot submit page (`/leaderboard/submit`): in-browser OCR (tesseract.js) pre-fills the form from the character card; league name is read from the image, league type is always chosen by the member. Screenshots are proof only; OCR doesn't verify them, so a maintainer still reviews every entry.

## Maintainer workflow

1. A member submits via `/leaderboard/submit` (site form), posts in Discord, or opens the issue form.
2. Add it, reviewing the screenshot, change and warnings before answering `y`:
   - Site form: `bun run leaderboard:add --netlify` lists submissions; `--netlify <number>` adds one. Needs `NETLIFY_AUTH_TOKEN` (Netlify: User settings > Applications > Personal access tokens).
   - Discord: copy the message, save the screenshot (or copy its link within a day), then `bun run leaderboard:add --discord --image <file|url>` (reads the message from the clipboard; `--message <file>` otherwise).
   - GitHub: `bun run leaderboard:add <issue>`.
3. Commit with the suggested message (it includes the screenshot file, and `Closes #<issue>` for issues) and push. Netlify rebuilds.
4. Site form: delete the submission in Netlify's Forms tab once it's live.

## Launch checklist

1. Add `data/leaderboard/<league>.json` for the 1.0 league with real, opt-in entries. `forbidden-rites.json` (the 0.5.5 event league, Sep 4 to Dec 11) is a test board with `Test_*` dummy entries and `"sample": true`: delete it, or remove the dummies and the flag and set it to `archived`.
2. ~~Remove `search: false` from the leaderboard pages.~~ Done 2026-12-07: the pages are public.
   Test the submit page with a few real screenshots first (full-screen character select, unascended, HC/SSF) and check the GitHub issue form pre-fills the dropdowns.
3. ~~Add the page to `nav`, `sidebar` and the home page.~~ Done 2026-12-07 (nav, a "Guild" sidebar group, and a home page tab).
4. Replace the placeholder Discord link in `config.mts` (the page tells members to post in `#leaderboard`).
5. Create a `leaderboard` label on GitHub so issue-form submissions are tagged.
6. Netlify: turn on form detection (Project configuration > Forms), deploy, and check the `leaderboard` form appears. Optionally add a submission notification (email or Slack) under Forms > Submission notifications. Send one test submission and add it with `leaderboard:add --netlify`.

## Goal

A `/leaderboard` page on the hub that ranks guild members' PoE2 characters, built entirely at build time from a data file in the repo. No API, no backend, no secrets. Every data change is a commit, and Netlify rebuilds the site.

## Why this design

- GGG's API needs an approved OAuth app and registrations are closed, so live data isn't an option yet.
- The site is static VitePress on Netlify, and it already uses a build-time loader (`patches.data.ts`). The leaderboard follows the same pattern.
- Splitting data, logic and view means Phase 2 (Discord sign-in + Netlify Functions + Supabase) and Phase 3 (official GGG character API) only swap out the data source.

## Architecture

```
data/leaderboard/<league>.json        Source of truth, one file per league
        │
        ▼
.vitepress/theme/leaderboard.ts       Pure logic: validate, normalize, sort, rank
        │
        ▼
.vitepress/theme/leaderboard.data.ts  Build-time loader: reads data files, calls the logic
        │
        ▼
.vitepress/theme/components/Leaderboard.vue   Table UI: sort, filter, highlight
        │
        ▼
leaderboard/index.md                  Page that renders <Leaderboard />
```

`data/` must hold JSON only: any `.md` there (even a README) would become a page.

## Data model (draft)

One file per league, e.g. `data/leaderboard/dawn-of-the-hunt.json` (example values are illustrative, not real dates):

```json
{
  "league": "Dawn of the Hunt",
  "status": "active",
  "startedAt": "2026-04-04",
  "entries": [
    {
      "id": "hexfist-witch",
      "player": "Hexfist",
      "character": "HexfistTheBold",
      "class": "Witch",
      "ascendancy": "Infernalist",
      "level": 94,
      "levelReachedAt": "2026-04-15",
      "mode": "softcore",
      "pobLink": "https://pobb.in/...",
      "updatedAt": "2026-12-01",
      "milestones": {
        "level90": "2026-04-12",
        "firstPinnacle": "2026-04-20"
      }
    }
  ]
}
```

| Field | Required | Notes |
|---|---|---|
| `id` | yes | Unique within the file, kebab-case |
| `player` | yes | Discord or guild display name (no real names, no emails) |
| `character` | yes | In-game character name |
| `class` / `ascendancy` | class yes, ascendancy optional | Checked against a fixed list of PoE2 classes and ascendancies |
| `level` | yes | Integer from 1 to 100 |
| `levelReachedAt` | yes | ISO date the current level was reached; used for tie-breaks |
| `mode` | yes | `softcore`, `hardcore`, `ssf` or `hcssf` |
| `pobLink` | no | Proof and build reference; pobb.in or a PoB code link |
| `image` | no | Proof screenshot: a file in the site (`/leaderboard/proofs/...`, must exist) or an https link (GitHub issues). Set by `leaderboard:add`; shown as the row thumbnail, cropped to the card's portrait |
| `updatedAt` | yes | ISO date the entry was last edited (shown as "last updated", not used for ranking) |
| `milestones` | no | ISO dates for race boards; must not be before the league's `startedAt` |

`status: "archived"` marks past leagues, which are kept for history.

## Boards

1. **Level board** (default): sort by level (descending), then by earliest `levelReachedAt`. (Not `updatedAt`: fixing a PoB link would otherwise drop someone's rank.)
2. **Race boards:** "first to level 90" and "first pinnacle kill", built from `milestones` and sorted by earliest date.
3. **Filters:** league (active by default, archived leagues selectable), mode, class.

Top 3 get gold, silver and bronze styling. The page shows "last updated" (the newest `updatedAt`) and the GGG disclaimer.

## Validation

- `leaderboard.ts` validates every entry: required fields, level range, known class and ascendancy, unique `id`, valid dates (milestones not before `startedAt`), URL format.
- The class and ascendancy list lives in one place in `leaderboard.ts`. New ascendancies arrive with leagues, so a maintainer must update the list at league start or the build fails on the first new-ascendancy entry.
- The loader **fails the build** on invalid data, with a message naming the file, entry and field. Netlify then keeps the last good deploy live, so bad data never ships.

## Submission workflow

1. Members submit on `/leaderboard/submit` (Netlify Forms, no account), or post in a Discord `#leaderboard` channel using the template (player, character, class, ascendancy, level, mode, PoB link, screenshot).
2. Optional: a GitHub Issue Form (`.github/ISSUE_TEMPLATE/leaderboard.yml`) with the same fields, for members who prefer it.
3. A maintainer runs `leaderboard:add`, commits and pushes, and Netlify rebuilds.

Rules to publish on the page: what counts as proof, how often to update, tie-break order, and that maintainers can remove entries.

## Testing

Vitest is already set up, so we add tests for:

- **Logic (`leaderboard.ts`):** sorting, tie-breaks, ranking, filtering, validation errors.
- **Property tests (fast-check):** ranks match the chosen tie rule (see open questions), sorting is stable, filtering never adds entries.
- **Component (`Leaderboard.vue`):** renders rows, sort and filter controls change the order, empty state, SSR-safe render.

## Build steps

0. Add `@vitejs/plugin-vue` (and `@vitest/coverage-v8` if we want coverage) as dev dependencies, so component tests don't rely on VitePress's copy.
1. Add the data folder with a sample league file (fake or opt-in data).
2. Write `leaderboard.ts` (types, class list, validation, sort and rank) with tests.
3. Write `leaderboard.data.ts`, the loader that reads `data/leaderboard/*.json`. Use the `watch` option (globs are relative to the loader file, so `watch: ['../../data/leaderboard/*.json']`); `load(watchedFiles)` receives the matched paths and the dev server reloads on change.
4. Build `Leaderboard.vue` (table, sort, filters, top-3 styling, mobile layout) with tests.
5. Add `leaderboard/index.md`, register the component, and add nav, sidebar and home feature card entries.
6. Add the submission template, optional issue form, and rules section.
7. Verify: run `bun run test:run` and `bun run docs:build`, preview locally, then check the Netlify deploy preview.

## Out of scope for Phase 1

User accounts, self-service editing, automatic sync from GGG, history charts. These come in Phase 2 and 3.

## Ideas for later

- GitHub Action that turns an approved submission issue into a PR editing the league JSON: run `bun run leaderboard:add <issue> --yes` and open a PR (needs Actions, currently blocked by the account billing lock).
- Claude vision in that Action if Tesseract struggles with messy full-screen screenshots (needs an API key secret).

## Open questions

All Phase 1 questions are answered (see Decisions). Still to confirm: the 1.0 league name, once GGG announces it.
