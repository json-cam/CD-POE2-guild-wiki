---
title: Guild Leaderboard
# Hidden until launch: not in nav, sidebar or site search
search: false
aside: false
---

<script setup>
import { data } from '../.vitepress/theme/leaderboard.data.ts'
</script>

# 🏆 Guild Leaderboard

Who's pushing deepest this league? Ranked by character level. If two characters are the same level, whoever got there first ranks higher.

<Leaderboard :leagues="data.leagues" />

## How to get on the board

The quickest way: [submit your character from a screenshot](./submit). We read the details from your screenshot, you check them and pick your league type, then press **Submit**. No account needed.

Or post in the guild Discord's `#leaderboard` channel with your screenshot, using this template (the PoB line is optional):

```text
Player: YourDiscordName
Character: YourCharacterName
Class / Ascendancy: Witch / Infernalist
Level: 94 (reached on 2026-12-20)
League: Forbidden Rites (Softcore / Hardcore / SSF / HC SSF)
PoB link: https://pobb.in/...
+ screenshot of your character select screen
```

Prefer GitHub? Open a [leaderboard submission issue](https://github.com/json-cam/CD-POE2-guild-wiki/issues/new?template=leaderboard.yml) instead.

## Rules

- **Proof:** a screenshot showing the character's name and level (character select screen works). A PoB link is encouraged, not required.
- **Updates:** post again whenever you level up. Maintainers update the board in batches, usually within a few days.
- **Ranking:** highest level first. If two characters are the same level, whoever reached it first ranks higher. If they reached it on the same day, they share the rank.
- **Alts welcome:** each character is its own entry, so you can list alts and characters in different modes.
- **Names:** we show your Discord or guild display name, never your real name.
- **Maintainers** can correct or remove entries, for example if proof is missing or a character was deleted.

---

<small>This product isn't affiliated with or endorsed by Grinding Gear Games in any way.</small>
