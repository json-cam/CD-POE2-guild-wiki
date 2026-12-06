<script setup>
import { computed } from 'vue'
import { formatDate, groupBySeries } from '../patches'

const props = defineProps({
    patches: { type: Array, default: () => [] }
})

const KIND_LABEL = { major: 'Major release', minor: 'Content patch', hotfix: 'Hotfix' }

const groups = computed(() => groupBySeries(props.patches))
</script>

<template>
    <div v-if="groups.length" class="patch-history">
        <details v-for="(g, i) in groups" :key="g.series" class="series" :open="i === 0">
            <summary>
                <span class="series-name">{{ g.series }}.x</span>
                <span class="series-meta">
                    {{ g.patches.length }} {{ g.patches.length === 1 ? 'release' : 'releases' }} ·
                    {{ formatDate(g.patches[g.patches.length - 1].date) }} – {{ formatDate(g.patches[0].date) }}
                </span>
            </summary>
            <ul>
                <li v-for="p in g.patches" :key="p.version" :class="p.kind">
                    <span class="version">{{ p.version }}</span>
                    <span class="kind">
                        {{ KIND_LABEL[p.kind] }}
                        <span v-if="p.upcoming" class="upcoming">(upcoming)</span>
                    </span>
                    <span class="date">{{ formatDate(p.date) }}</span>
                    <span class="links">
                        <a v-if="p.notesUrl" :href="p.notesUrl" target="_blank" rel="noopener">Official notes</a>
                        <a :href="p.wikiUrl" target="_blank" rel="noopener">Wiki</a>
                    </span>
                </li>
            </ul>
        </details>
    </div>
    <slot v-else />
</template>

<style scoped>
.series {
    margin: 12px 0;
    background: var(--vp-c-bg-soft);
    border: 1px solid var(--vp-c-divider);
    border-radius: 12px;
    overflow: hidden;
}

summary {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 12px;
    padding: 14px 16px;
    cursor: pointer;
}

.series[open] summary {
    border-bottom: 1px solid var(--vp-c-divider);
}

.series-name {
    font-weight: bold;
    color: var(--vp-c-brand);
    font-family: var(--vp-font-family-mono);
}

.series-meta {
    color: var(--vp-c-text-2);
    font-size: 0.85rem;
}

ul {
    list-style: none;
    margin: 0 !important;
    padding: 0 !important;
}

li {
    display: grid;
    grid-template-columns: 80px 1fr auto auto;
    align-items: center;
    gap: 12px;
    margin: 0 !important;
    padding: 10px 16px;
    font-size: 0.9rem;
}

li + li {
    border-top: 1px solid var(--vp-c-divider);
}

li.major {
    background: var(--vp-c-brand-soft);
}

.version {
    font-family: var(--vp-font-family-mono);
    font-weight: bold;
    color: var(--vp-c-text-1);
}

.kind,
.date {
    color: var(--vp-c-text-2);
}

.upcoming {
    color: var(--vp-c-warning-1);
}

.links {
    display: flex;
    gap: 12px;
}

.links a {
    color: var(--vp-c-brand);
    font-weight: 500;
    text-decoration: none;
}

.links a:hover {
    text-decoration: underline;
}

@media (max-width: 640px) {
    li {
        grid-template-columns: 64px 1fr;
    }

    .date,
    .links {
        grid-column: 2;
    }
}
</style>
