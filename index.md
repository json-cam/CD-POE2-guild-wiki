---
# https://vitepress.dev/reference/default-theme-home-page
layout: home

hero:
  name: "PoE2 Guild resource hub (v0.1)"
  text: "Guild Resource Hub, for all things related to Path of Exile 2."
  tagline: A curated knowledge base by Exiles, for Exiles.
  image:
    src: /logo-2x.webp
    alt: PoE2 Logo
  actions:
    - theme: brand
      text: View Resources
      link: /fundamentals/tips

features:
  - title: 📚 Fundamentals
    details: Leveling guides, currency basics, and "Day 1" tips for newcomers.
    link: /fundamentals/tips
  - title: ⚔️ Boss Mechanics
    details: Deep dives into Act bosses and Endgame encounters. Don't waste portals.
    link: /bosses/index
  - title: ⚒️ Crafting Bench
    details: How to use gold, essences, and orbs to fix your gear.
    link: /crafting/index
---

<script setup>
import { data } from './.vitepress/theme/patches.data.ts'
import { data as board } from './.vitepress/theme/leaderboard.data.ts'

const homeTabs = [
  { id: 'patches', label: '📝 Patch Notes' },
  { id: 'leaderboard', label: '🏆 Leaderboard' },
]
</script>

<Tabs name="home" :tabs="homeTabs">
<template #patches>

<PatchList :patches="data.latest" :limit="5">
  <LinkCard
    title="Official Patch Notes Forum"
    desc="Couldn't load the latest patches. Check GGG's patch notes forum directly."
    link="https://www.pathofexile.com/forum/view-forum/2212"
    icon="⚖️"
  />
</PatchList>

[Full patch history →](/patches/)

</template>
<template #leaderboard>

<Leaderboard :leagues="board.leagues" :limit="10" />

[Full leaderboard and how to get on it →](/leaderboard/)

</template>
</Tabs>

<LinkCard
  title="Official PoE2 Website"
  desc="The main hub for all news and media directly from GGG."
  link="https://pathofexile2.com"
  icon="🌐"
/>

<small>Patch data from <a href="https://www.poe2wiki.net/wiki/Version_history" target="_blank" rel="noopener">poe2wiki.net</a> (CC BY-NC-SA 3.0) and GGG's Steam announcements. This product isn't affiliated with or endorsed by Grinding Gear Games in any way.</small>
