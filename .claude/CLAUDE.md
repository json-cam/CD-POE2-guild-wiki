# Slightly Overcapped Hub — PoE2 Guild Resource Hub

A static resource site for a Path of Exile 2 guild: guides, tips, boss tactics and (planned) a guild leaderboard.

- Live site: https://slightlyovercapped.netlify.app/
- Repo: https://github.com/json-cam/CD-POE2-guild-wiki

## Stack

- **VitePress 2 (alpha)** static site, default theme extended with Vue 3 SFCs.
- **Bun** is the package manager (`bun.lock`). Do not use npm (`package-lock.json` is gitignored). Locally Bun lives in `~/.bun/bin`; if `bun` isn't found, use `~/.bun/bin/bun`.
- **Netlify** builds with `bun run docs:build` and publishes `.vitepress/dist` (see `netlify.toml`).
- **Vitest** + `@vue/test-utils` + `happy-dom` for tests; `fast-check` is available for property tests.
- No backend, no database, no secrets. Everything is resolved at build time.

## Commands

```bash
bun install
bun run docs:dev       # local dev server
bun run docs:build     # production build (what Netlify runs)
bun run docs:preview   # preview the built site
bun run test:run       # run tests once
bun run patches:update # refresh data/patches.json from the wiki (commit the result)
bun run leaderboard:add <issue>  # add/update a leaderboard entry from a submission issue (needs gh)
```

## Layout

```
index.md                         Home page (hero + feature cards + patch notes)
fundamentals/ resources/ levelingGuides/   Content pages (Markdown)
patches/index.md                 Patch history page (data from patches.data.ts)
leaderboard/index.md             Guild leaderboard page (hidden until launch)
leaderboard/submit.md            Submit-from-screenshot page (hidden until launch)
data/leaderboard/*.json          Leaderboard data, one file per league (JSON only, never .md)
public/                          Static assets served as-is (images, PDFs)
.vitepress/config.mts            Site config: title, nav, sidebar, search
.vitepress/theme/index.ts        Theme entry; registers global components
.vitepress/theme/components/     Vue components (LinkCard, VideoCard, PdfDoc, ComingSoon, PatchList, PatchHistory, Leaderboard, SubmitCharacter)
.vitepress/theme/*.data.ts       VitePress build-time data loaders
.vitepress/theme/patches.ts      Pure patch logic (parse, sort, group, Steam merge), tested in __tests__/
.vitepress/theme/patchSources.ts Network fetchers: poe2wiki.net (snapshot only) and Steam news
data/patches.json                Committed wiki snapshot of all versions (refresh: bun run patches:update)
scripts/update-patches.ts        Refreshes data/patches.json from the wiki
scripts/leaderboard-add.ts       Maintainer command: submission issue -> league JSON entry
.vitepress/theme/leaderboard.ts  Pure leaderboard logic (validate, rank, filter) and the class/ascendancy list
.vitepress/theme/submission.ts   Pure screenshot-text parsing and submission outputs (issue URL, Discord text, JSON)
.vitepress/theme/cardOcr.ts      Browser-only OCR wrapper (tesseract.js, lazy-loaded)
.github/workflows/               refresh-patches.yml: refresh snapshot or rebuild, twice a day (needs NETLIFY_BUILD_HOOK)
.claude/                         Claude Code files (not published)
```

## Conventions

- **Every `.md` file becomes a page**, except those in `node_modules/`, `dist/` and dot folders. That includes `public/` and the repo root. Put notes, plans and docs under `.claude/` (e.g. `.claude/notes/`, `.claude/plans/`).
- **New page:** add a Markdown file in the right content folder, then add it to `sidebar` (and `nav` if top-level) in `.vitepress/config.mts`. Links in the sidebar that point to missing pages fall through to `ComingSoon.vue` (the 404 slot).
- **New component:** create it in `.vitepress/theme/components/`, use `<script setup>`, and register it globally in `.vitepress/theme/index.ts` so Markdown pages can use it.
- **Styling:** scoped styles only, and use VitePress CSS variables (`--vp-c-bg-soft`, `--vp-c-divider`, `--vp-c-brand`, `--vp-c-text-1/2`, ...) so light and dark mode both work. Follow the look of `LinkCard.vue`.
- **External data:** fetch it in a build-time loader (`defineLoader` in a `*.data.ts` file), never at runtime from the browser. Loaders must fail soft for optional data (return an empty result and log) but fail the build for data we own and that must be valid (e.g. leaderboard data).
- **Components must be SSR-safe:** no `window`/`document` at module top level; use `onMounted` or `<ClientOnly>` for browser-only code.
- **Tests:** put them in `.vitepress/theme/__tests__/` as `*.test.ts`. Keep logic in plain `.ts` modules so it can be tested without mounting components. macOS filenames are case-insensitive, so test file names must differ by more than case (e.g. `leaderboard.test.ts` and `LeaderboardComponent.test.ts`).
- Keep comments short and plain. Keep components small and single-purpose.
- Content tone: practical, guild-friendly, PoE2 terminology (ascendancy, pinnacle, atlas, etc.).

## Path of Exile data rules

- GGG's official API needs an approved OAuth app, and **new registrations are currently closed**. Do not build features that depend on it until the project has a client.
- Do not scrape or call third-party sites' private APIs (poe.ninja build data blocks third-party apps). GGG's forum is behind Cloudflare; don't work around it with proxies.
- Patch data comes from poe2wiki.net's public MediaWiki API (`cargoquery` on the `versions` table, plus each version page's `<ref name="Patch Notes">` citation for the official forum link). Content is CC BY-NC-SA 3.0: keep the credit line wherever it's shown. Send a generic User-Agent, no personal or project details.
- **poe2wiki.net blocks datacenter IPs** (Netlify builds get HTTP 403), so the build never calls the wiki. It reads the committed snapshot `data/patches.json`, refreshed with `bun run patches:update` (locally, or by the workflow if GitHub's runners aren't blocked too). Don't try to get around the block with proxies.
- At build time the loader also reads Steam's public news API (`ISteamNews/GetNewsForApp`, app 2694490) and puts patch-notes posts newer than the snapshot on top of the home page list. Steam only has major patch notes, not hotfixes, and is optional (fails soft). A missing or invalid snapshot fails the build.
- Build-time data only refreshes when the site rebuilds. `.github/workflows/refresh-patches.yml` runs twice a day: commits the snapshot if the wiki changed (the push rebuilds Netlify), otherwise calls the Netlify build hook.
- Any page showing GGG-derived data must include: "This product isn't affiliated with or endorsed by Grinding Gear Games in any way."

## Leaderboard (in progress)

Phase 1 is a data-file leaderboard rendered at build time, with no API and no backend. The full plan, decisions and launch checklist are in `.claude/plans/leaderboard-phase1.md`; read it before working on the leaderboard. Keep data loading, ranking logic and rendering separate so a later backend (Phase 2) only replaces the data source.

- Data flow: `data/leaderboard/*.json` → `leaderboard.data.ts` (reads files) → `leaderboard.ts` (`parseLeagues` validates and throws on any error) → `Leaderboard.vue`.
- Invalid data fails the build with file, entry and field in the message. Unknown fields are errors, so typos get caught.
- `CLASSES` in `leaderboard.ts` must be updated when a league adds ascendancies; check poe2wiki.net's Character class page. The screenshot parser uses the same list.
- Submissions: `/leaderboard/submit` reads a character card screenshot with tesseract.js **in the browser** (nothing is uploaded), pre-fills a form, and the member picks the league type (never guessed from the image). Output: a pre-filled GitHub issue (`.github/ISSUE_TEMPLATE/leaderboard.yml`; URL params must match its field ids, and those fields must be text inputs because GitHub doesn't pre-fill dropdowns; `issueForm.test.ts` checks both), Discord text, or a JSON entry for maintainers.
- Maintainers add submissions with `bun run leaderboard:add <issue>`: it parses the issue (`parseIssueBody`), finds the league file by name (or `--league <file>`), upserts by character name (`upsertEntry`: keeps id, milestones, PoB link and the earlier date at the same level), validates like the build, and asks before saving (`--dry-run`, `--yes`). Commit with `Closes #<issue>` to close the issue on push.
- OCR parsing anchors on the `Level <n> <class or ascendancy>` line: name above, league below. Upscaling made portrait noise worse, so images are read at original size.

## Known issues

- GitHub Actions don't run on this account right now ("account is locked due to a billing issue"). Fix it in GitHub billing settings; until then refresh patch data locally with `bun run patches:update` and commit.

- Discord link in `.vitepress/config.mts` is a placeholder (`discord.gg/yourlink`).
- Links to pages that don't exist yet show `ComingSoon.vue`: nav `/faq/faq`, sidebar `/fundamentals/currency` and `/bosses/*`, home feature cards `/bosses/index` and `/crafting/index`.
