# Guild Leaderboard: Phase 1 Plan

Status: planning, no code written yet.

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

1. Members post updates in a Discord `#leaderboard` channel using a pinned template (character, class, ascendancy, level, mode, PoB link, screenshot).
2. Optional: a GitHub Issue Form (`.github/ISSUE_TEMPLATE/leaderboard.yml`) with the same fields, for members who prefer it.
3. A maintainer updates the JSON and pushes, and Netlify rebuilds.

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

## Open questions

- [ ] Which boards at launch: level only, or races too?
- [ ] Submission channel: Discord, GitHub issue form, or both?
- [ ] Is a PoB link required as proof, or just encouraged?
- [ ] Public page, or hidden from nav and shared by link only?
- [ ] Current league name and start date for the first data file.
- [ ] Ties: shared rank (1, 1, 3) or unique rank (1, 2, 3) broken by `levelReachedAt` then name?
- [ ] Can one player have several entries (alts, different modes)?
- [ ] Default level board: all modes mixed, or softcore only?
