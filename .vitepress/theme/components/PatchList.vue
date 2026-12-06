<script setup>
import { computed, ref, onMounted } from 'vue'
import { formatDate, relativeDays } from '../patches'
import { localIsoDate } from '../dates'

const props = defineProps({
    patches: { type: Array, default: () => [] },
    limit: { type: Number, default: 5 }
})

const KIND_LABEL = { major: 'Major release', minor: 'Content patch', hotfix: 'Hotfix' }

const shown = computed(() => props.patches.slice(0, props.limit))
// Newest released patch (an upcoming one can sit above it)
const latest = computed(() => props.patches.find((p) => !p.upcoming))
const key = (p) => p.version || p.wikiUrl

// Relative dates need the visitor's "today", so they render client-side only
const today = ref(null)
onMounted(() => {
    today.value = localIsoDate()
})
</script>

<template>
    <div v-if="shown.length" class="patch-list">
        <a v-for="p in shown" :key="key(p)" :href="p.notesUrl ?? p.wikiUrl" target="_blank" rel="noopener"
            class="patch-card" :class="p.kind">
            <div class="version">{{ p.version || 'New' }}</div>
            <div class="info">
                <h4 class="title">
                    {{ p.title ?? KIND_LABEL[p.kind] }}
                    <span v-if="p.upcoming" class="tag upcoming">Upcoming</span>
                    <span v-else-if="p === latest" class="tag latest">Latest</span>
                </h4>
                <p class="meta">
                    {{ formatDate(p.date) }}<span v-if="p.source === 'steam'"> · via Steam</span>
                    <span v-if="today"> · {{ relativeDays(p.date, today) }}</span>
                </p>
            </div>
            <div class="arrow">→</div>
        </a>
    </div>
    <slot v-else />
</template>

<style scoped>
.patch-card {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 16px;
    margin: 12px 0;
    background: var(--vp-c-bg-soft);
    border: 1px solid var(--vp-c-divider);
    border-radius: 12px;
    text-decoration: none !important;
    transition: all 0.2s ease;
}

.patch-card:hover {
    border-color: var(--vp-c-brand);
    background: var(--vp-c-bg-mute);
    transform: translateY(-2px);
}

.patch-card.major {
    border-left: 4px solid var(--vp-c-brand);
}

.version {
    min-width: 64px;
    height: 48px;
    padding: 0 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    background: var(--vp-c-bg-alt);
    color: var(--vp-c-brand);
    font-family: var(--vp-font-family-mono);
    font-weight: bold;
    font-size: 0.9rem;
}

.info {
    flex: 1;
}

.title {
    margin: 0 !important;
    color: var(--vp-c-text-1);
    font-size: 1rem;
}

.meta {
    margin: 4px 0 0 !important;
    color: var(--vp-c-text-2);
    font-size: 0.85rem;
}

.tag {
    margin-left: 6px;
    padding: 1px 8px;
    border-radius: 999px;
    font-size: 0.7rem;
    font-weight: 600;
    vertical-align: middle;
}

.tag.latest {
    background: var(--vp-c-brand-soft);
    color: var(--vp-c-brand);
}

.tag.upcoming {
    background: var(--vp-c-warning-soft);
    color: var(--vp-c-warning-1);
}

.arrow {
    color: var(--vp-c-brand);
    font-weight: bold;
    opacity: 0.5;
}

.patch-card:hover .arrow {
    opacity: 1;
}
</style>
