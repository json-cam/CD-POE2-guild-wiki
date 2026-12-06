<template>
    <div class="pdf-wrapper">
        <div class="pdf-header">
            <span class="pdf-title">📄 PDF Doc</span>
            <a :href="src" download class="download-btn">Download</a>
        </div>

        <div ref="content" class="pdf-content">
            <ClientOnly>
                <component :is="PdfEmbed" v-if="PdfEmbed && pageWidth" :source="src" :scale="scale"
                    :width="pageWidth" />
            </ClientOnly>
        </div>
    </div>
</template>

<script setup>
import { shallowRef, ref, onMounted, onBeforeUnmount } from 'vue'

defineProps({
    src: String,
    // Render sharpness only; page size follows the container width
    scale: {
        type: Number,
        default: 2
    }
})

const PdfEmbed = shallowRef(null)
const content = ref(null)
const pageWidth = ref(0)

// Fit pages to the container, minus its horizontal padding
function measure() {
    if (content.value) pageWidth.value = Math.max(content.value.clientWidth - 40, 200)
}

onMounted(async () => {
    measure()
    window.addEventListener('resize', measure)
    const module = await import('vue-pdf-embed')
    PdfEmbed.value = module.default
})

onBeforeUnmount(() => window.removeEventListener('resize', measure))
</script>

<style scoped>
.pdf-wrapper {
    width: 100%;
    margin: 24px 0;
    border: 1px solid var(--vp-c-divider);
    border-radius: 12px;
    overflow: hidden;
}

.pdf-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 16px;
    background: var(--vp-c-bg-soft);
    border-bottom: 1px solid var(--vp-c-divider);
}

.pdf-title {
    font-weight: 600;
    color: var(--vp-c-text-1);
}

.download-btn {
    color: var(--vp-c-brand);
    font-weight: bold;
    text-decoration: none;
}

.download-btn:hover {
    text-decoration: underline;
}

.pdf-content {
    max-height: 800px;
    overflow-y: auto;
    padding: 20px;
    background: var(--vp-c-bg-alt);
}

:deep(.vue-pdf-embed > div) {
    margin: 0 auto 16px;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
}
</style>
