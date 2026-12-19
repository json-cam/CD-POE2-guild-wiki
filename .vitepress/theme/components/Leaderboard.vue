<script setup>
import { computed, ref, watch } from 'vue'
import { CLASSES, MODES, MODE_LABEL, filterEntries, lastUpdated, rankEntries } from '../leaderboard'

const props = defineProps({
    // Validated leagues, active first (see leaderboard.data.ts)
    leagues: { type: Array, default: () => [] },
    // Show only the top N rows (0 = all), e.g. on the home page
    limit: { type: Number, default: 0 }
})

const leagueName = ref(props.leagues[0]?.league ?? '')
const mode = ref('')
const cls = ref('')

const league = computed(() => props.leagues.find((l) => l.league === leagueName.value))
const ranked = computed(() =>
    league.value ? rankEntries(filterEntries(league.value.entries, { mode: mode.value, class: cls.value })) : []
)
const rows = computed(() => (props.limit > 0 ? ranked.value.slice(0, props.limit) : ranked.value))
const updated = computed(() => (league.value ? lastUpdated(league.value) : null))

// Only offer classes that appear in the selected league
const classOptions = computed(() => {
    const used = new Set(league.value?.entries.map((e) => e.class))
    return Object.keys(CLASSES).filter((c) => used.has(c))
})

// Reset filters when switching leagues
watch(leagueName, () => {
    mode.value = ''
    cls.value = ''
})

const MEDAL = { 1: 'gold', 2: 'silver', 3: 'bronze' }
</script>

<template>
    <div class="leaderboard">
        <p v-if="!leagues.length" class="empty">No leaderboard data yet. Check back once the league is underway!</p>

        <template v-else>
            <div v-if="league?.sample" class="sample-banner">
                Sample data: these characters are made up to preview the leaderboard.
            </div>

            <div class="controls">
                <label v-if="leagues.length > 1">
                    League
                    <select v-model="leagueName">
                        <option v-for="l in leagues" :key="l.league" :value="l.league">
                            {{ l.league }}{{ l.status === 'archived' ? ' (archived)' : '' }}
                        </option>
                    </select>
                </label>
                <label>
                    Mode
                    <select v-model="mode">
                        <option value="">All modes</option>
                        <option v-for="m in MODES" :key="m" :value="m">{{ MODE_LABEL[m] }}</option>
                    </select>
                </label>
                <label>
                    Class
                    <select v-model="cls">
                        <option value="">All classes</option>
                        <option v-for="c in classOptions" :key="c" :value="c">{{ c }}</option>
                    </select>
                </label>
            </div>

            <div class="table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th class="rank">#</th>
                            <th class="image"><span class="sr-only">Screenshot</span></th>
                            <th>Character</th>
                            <th>Class</th>
                            <th>Ascendancy</th>
                            <th class="level">Level</th>
                            <th class="hide-sm">Mode</th>
                            <th class="hide-sm">Build</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="e in rows" :key="e.id" :class="MEDAL[e.rank]">
                            <td class="rank"><span class="rank-badge">{{ e.rank }}</span></td>
                            <td class="image">
                                <a v-if="e.image" :href="e.image" target="_blank" rel="noopener"
                                    :title="`Open ${e.character}'s screenshot`">
                                    <img :src="e.image" :alt="`Screenshot of ${e.character}`" class="thumb"
                                        loading="lazy" />
                                </a>
                                <span v-else class="thumb placeholder" aria-hidden="true">{{ e.class[0] }}</span>
                            </td>
                            <td>
                                <div class="character">{{ e.character }}</div>
                                <div class="player">{{ e.player }}</div>
                            </td>
                            <td>{{ e.class }}</td>
                            <td>
                                <span v-if="e.ascendancy">{{ e.ascendancy }}</span>
                                <span v-else class="muted" title="Not ascended yet">–</span>
                            </td>
                            <td class="level">{{ e.level }}</td>
                            <td class="hide-sm">{{ MODE_LABEL[e.mode] }}</td>
                            <td class="hide-sm">
                                <a v-if="e.pobLink" :href="e.pobLink" target="_blank" rel="noopener">PoB</a>
                                <span v-else class="muted">–</span>
                            </td>
                        </tr>
                        <tr v-if="!rows.length">
                            <td colspan="8" class="empty">No characters match these filters.</td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <p v-if="rows.length < ranked.length" class="updated">
                Showing the top {{ rows.length }} of {{ ranked.length }}.
            </p>
            <p v-if="updated" class="updated">
                {{ league.league }} · started {{ league.startedAt }} · last updated {{ updated }}
            </p>
        </template>
    </div>
</template>

<style scoped>
.leaderboard {
    margin: 24px 0;
}

.sample-banner {
    padding: 10px 16px;
    margin-bottom: 16px;
    border-radius: 8px;
    background: var(--vp-c-warning-soft);
    color: var(--vp-c-text-1);
    font-size: 0.9rem;
}

.controls {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin-bottom: 16px;
}

.controls label {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.85rem;
    color: var(--vp-c-text-2);
}

.controls select {
    padding: 6px 10px;
    border: 1px solid var(--vp-c-divider);
    border-radius: 8px;
    background: var(--vp-c-bg-soft);
    color: var(--vp-c-text-1);
    font-size: 0.9rem;
    cursor: pointer;
}

.controls select:hover,
.controls select:focus {
    border-color: var(--vp-c-brand);
}

.table-wrap {
    overflow-x: auto;
    border: 1px solid var(--vp-c-divider);
    border-radius: 12px;
}

table {
    display: table;
    width: 100%;
    margin: 0 !important;
    border-collapse: collapse;
}

th,
td {
    border: none !important;
    border-bottom: 1px solid var(--vp-c-divider) !important;
    padding: 10px 14px !important;
    text-align: left;
}

tbody tr:last-child td {
    border-bottom: none !important;
}

th {
    background: var(--vp-c-bg-soft);
    color: var(--vp-c-text-2);
    font-size: 0.8rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
}

tr {
    background: transparent !important;
}

.rank,
.level {
    width: 1%;
    white-space: nowrap;
    text-align: center;
}

.rank-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 28px;
    height: 28px;
    border-radius: 50%;
    font-weight: bold;
    color: var(--vp-c-text-2);
}

.level {
    font-weight: bold;
    color: var(--vp-c-text-1);
}

/* Screenshot thumbnail: crops to the left of the card, where the portrait is */
.image {
    width: 1%;
    padding-right: 0 !important;
}

.thumb {
    display: block;
    width: 44px;
    height: 44px;
    border-radius: 8px;
    border: 1px solid var(--vp-c-divider);
    object-fit: cover;
    object-position: left center;
    transition: border-color 0.2s ease;
}

a:hover .thumb {
    border-color: var(--vp-c-brand);
}

.thumb.placeholder {
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--vp-c-bg-soft);
    color: var(--vp-c-text-2);
    font-weight: bold;
}

.sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
}

.character {
    font-weight: 600;
    color: var(--vp-c-text-1);
}

.player,
.muted {
    font-size: 0.8rem;
    color: var(--vp-c-text-2);
}

/* Top 3: fixed medal colors, readable in light and dark mode */
tr.gold .rank-badge {
    background: #e8b923;
    color: #2b2100;
}

tr.silver .rank-badge {
    background: #b8bfc7;
    color: #1f2328;
}

tr.bronze .rank-badge {
    background: #c27c46;
    color: #2a1608;
}

tr.gold td {
    background: var(--vp-c-brand-soft);
}

a {
    color: var(--vp-c-brand);
    font-weight: 500;
}

.empty {
    text-align: center;
    color: var(--vp-c-text-2);
    padding: 24px !important;
}

.updated {
    margin-top: 8px;
    font-size: 0.8rem;
    color: var(--vp-c-text-2);
}

@media (max-width: 640px) {
    .hide-sm {
        display: none;
    }

    th,
    td {
        padding: 8px 10px !important;
    }
}
</style>
