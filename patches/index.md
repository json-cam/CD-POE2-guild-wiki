---
title: Patch History
---

<script setup>
import { data } from '../.vitepress/theme/patches.data.ts'
</script>

# 📜 Patch History

Every Path of Exile 2 release, newest first: major releases, content patches and hotfixes. Each entry links to GGG's official patch notes and the matching wiki page.

<PatchHistory :patches="data.patches">

::: warning Patch list unavailable
We couldn't load the patch list during the last site build. Check [GGG's patch notes forum](https://www.pathofexile.com/forum/view-forum/2212) or the [wiki version history](https://www.poe2wiki.net/wiki/Version_history).
:::

</PatchHistory>

---

<small>Last updated {{ data.fetchedAt }}. Patch data from <a href="https://www.poe2wiki.net/wiki/Version_history" target="_blank" rel="noopener">poe2wiki.net</a> (CC BY-NC-SA 3.0). This product isn't affiliated with or endorsed by Grinding Gear Games in any way.</small>
