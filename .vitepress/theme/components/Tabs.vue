<script setup>
import { ref } from 'vue'

// Tabs with one named slot per tab: <Tabs :tabs="[{ id: 'a', label: 'A' }]"><template #a>…</template></Tabs>
const props = defineProps({
    tabs: { type: Array, required: true },
    // Prefix for element ids, so two tab sets on one page don't clash
    name: { type: String, default: 'tabs' }
})

const active = ref(props.tabs[0]?.id)
const buttons = ref([])

// Arrow keys move between tabs (WAI-ARIA tabs pattern)
function onKey(e, index) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const next = (index + step + props.tabs.length) % props.tabs.length
    active.value = props.tabs.at(next).id
    buttons.value.at(next)?.focus()
}
</script>

<template>
    <div class="tabs">
        <div class="tablist" role="tablist">
            <button v-for="(t, i) in tabs" :key="t.id" ref="buttons" type="button" role="tab"
                :id="`${name}-tab-${t.id}`" :aria-controls="`${name}-panel-${t.id}`"
                :aria-selected="active === t.id" :tabindex="active === t.id ? 0 : -1"
                :class="{ active: active === t.id }" @click="active = t.id" @keydown="onKey($event, i)">
                {{ t.label }}
            </button>
        </div>
        <div v-for="t in tabs" :key="t.id" v-show="active === t.id" role="tabpanel"
            :id="`${name}-panel-${t.id}`" :aria-labelledby="`${name}-tab-${t.id}`" class="panel">
            <slot :name="t.id" />
        </div>
    </div>
</template>

<style scoped>
.tabs {
    margin: 24px 0;
}

.tablist {
    display: flex;
    gap: 4px;
    border-bottom: 1px solid var(--vp-c-divider);
}

.tablist button {
    padding: 10px 16px;
    margin-bottom: -1px;
    border-bottom: 2px solid transparent;
    color: var(--vp-c-text-2);
    font-size: 0.95rem;
    font-weight: 600;
    cursor: pointer;
    transition: color 0.2s ease, border-color 0.2s ease;
}

.tablist button:hover {
    color: var(--vp-c-text-1);
}

.tablist button.active {
    color: var(--vp-c-brand);
    border-bottom-color: var(--vp-c-brand);
}

.tablist button:focus-visible {
    outline: 2px solid var(--vp-c-brand);
    outline-offset: -2px;
    border-radius: 6px 6px 0 0;
}

.panel {
    padding-top: 8px;
}
</style>
