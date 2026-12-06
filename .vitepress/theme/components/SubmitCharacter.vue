<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { CLASSES, MODES, MODE_LABEL } from '../leaderboard'
import { localIsoDate } from '../dates'
import {
    MAX_UPLOAD_BYTES, buildFormData, discordText, issueUrl, missingFields, parseCardText, toEntry
} from '../submission'

const form = reactive({
    player: '',
    character: '',
    class: '',
    ascendancy: '',
    level: null,
    mode: '',
    league: '',
    levelReachedAt: '',
    pobLink: ''
})

// Which fields came from the screenshot, so we can ask the member to double-check them
const fromImage = reactive(new Set())

const status = ref('idle') // idle | reading | done | error
const progress = ref(0)
const preview = ref('')
const screenshot = ref(null) // the File, sent with the site form
const sendState = ref('idle') // idle | sending | sent | failed
const sendError = ref('')
const copied = ref('')
const dragging = ref(false)

const ascendancies = computed(() => CLASSES[form.class] ?? [])
const missing = computed(() => missingFields(form))
const ready = computed(() => missing.value.length === 0)
const canSend = computed(() => ready.value && screenshot.value && sendState.value !== 'sending')
const today = () => localIsoDate()
const entryJson = computed(() => JSON.stringify(toEntry(form, today()), null, 2))

function onClassChange() {
    if (!ascendancies.value.includes(form.ascendancy)) form.ascendancy = ''
}

async function handleFile(file) {
    if (!file || !file.type.startsWith('image/')) return
    if (preview.value) URL.revokeObjectURL(preview.value)
    preview.value = URL.createObjectURL(file)
    screenshot.value = file
    status.value = 'reading'
    progress.value = 0
    try {
        const { readCardText } = await import('../cardOcr')
        const card = parseCardText(await readCardText(file, (p) => (progress.value = p)))
        fromImage.clear()
        for (const key of ['character', 'level', 'class', 'ascendancy', 'league']) {
            if (card[key]) {
                form[key] = card[key]
                fromImage.add(key)
            }
        }
        status.value = 'done'
    } catch (e) {
        console.error('Screenshot read failed:', e)
        status.value = 'error'
    }
}

const onPick = (e) => handleFile(e.target.files?.[0])
const onDrop = (e) => {
    dragging.value = false
    handleFile(e.dataTransfer?.files?.[0])
}
const onPaste = (e) => {
    const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith('image/'))
    if (item) handleFile(item.getAsFile())
}

async function copy(text, what) {
    await navigator.clipboard.writeText(text)
    copied.value = what
    setTimeout(() => (copied.value = ''), 2000)
}

// Posts to Netlify Forms (declared in public/forms/leaderboard.html). No account needed.
async function sendToSite() {
    sendState.value = 'sending'
    sendError.value = ''
    try {
        const { fitImage } = await import('../imageFile')
        const file = await fitImage(screenshot.value, MAX_UPLOAD_BYTES)
        const res = await fetch('/', { method: 'POST', body: buildFormData(form, file, file.name) })
        if (!res.ok) throw new Error(`The site answered ${res.status}`)
        sendState.value = 'sent'
    } catch (e) {
        console.error('Submission failed:', e)
        sendError.value = e instanceof Error ? e.message : String(e)
        sendState.value = 'failed'
    }
}

// Editing after a send means a new submission
watch([form, screenshot], () => {
    if (sendState.value === 'sent') sendState.value = 'idle'
})

const openIssue = () => window.open(issueUrl(form), '_blank', 'noopener')

onMounted(() => {
    form.levelReachedAt = today()
    window.addEventListener('paste', onPaste)
})
onBeforeUnmount(() => {
    window.removeEventListener('paste', onPaste)
    if (preview.value) URL.revokeObjectURL(preview.value)
})
</script>

<template>
    <div class="submit">
        <label class="dropzone" :class="{ dragging }" @dragover.prevent="dragging = true"
            @dragleave="dragging = false" @drop.prevent="onDrop">
            <input type="file" accept="image/*" @change="onPick" />
            <img v-if="preview" :src="preview" alt="Your character screenshot" />
            <span v-else>📸 Drop, paste or click to add a screenshot of your character</span>
        </label>

        <p v-if="status === 'reading'" class="status">Reading screenshot… {{ progress }}%</p>
        <p v-else-if="status === 'done'" class="status ok">
            Filled in what we could read. Check the highlighted fields, then fill in the rest.
        </p>
        <p v-else-if="status === 'error'" class="status err">
            Couldn't read that screenshot. You can still fill in the form by hand.
        </p>

        <form class="fields" @submit.prevent>
            <label>
                Player (Discord name)
                <input v-model.trim="form.player" placeholder="Your Discord or guild name" />
            </label>
            <label :class="{ read: fromImage.has('character') }">
                Character
                <input v-model.trim="form.character" />
            </label>
            <label :class="{ read: fromImage.has('class') }">
                Class
                <select v-model="form.class" @change="onClassChange">
                    <option value="" disabled>Choose…</option>
                    <option v-for="c in Object.keys(CLASSES)" :key="c" :value="c">{{ c }}</option>
                </select>
            </label>
            <label :class="{ read: fromImage.has('ascendancy') }">
                Ascendancy
                <select v-model="form.ascendancy" :disabled="!form.class">
                    <option value="">Not ascended yet</option>
                    <option v-for="a in ascendancies" :key="a" :value="a">{{ a }}</option>
                </select>
            </label>
            <label :class="{ read: fromImage.has('level') }">
                Level
                <input v-model.number="form.level" type="number" min="1" max="100" />
            </label>
            <label>
                Date reached
                <input v-model="form.levelReachedAt" type="date" />
            </label>
            <label :class="{ read: fromImage.has('league') }">
                League
                <input v-model.trim="form.league" placeholder="e.g. Forbidden Rites" />
            </label>
            <label>
                League type
                <select v-model="form.mode">
                    <option value="" disabled>Choose…</option>
                    <option v-for="m in MODES" :key="m" :value="m">{{ MODE_LABEL[m] }}</option>
                </select>
            </label>
            <label class="wide">
                PoB link (optional)
                <input v-model.trim="form.pobLink" type="url" placeholder="https://pobb.in/..." />
            </label>
        </form>

        <p v-if="!ready" class="missing">Still needed: {{ missing.join(', ') }}</p>

        <p v-if="ready && !screenshot" class="missing">Add your screenshot to submit (it's your proof).</p>

        <div class="actions">
            <button type="button" class="primary" :disabled="!canSend" @click="sendToSite">
                {{ sendState === 'sending' ? 'Sending…' : 'Submit' }}
            </button>
            <button type="button" :disabled="!ready" @click="copy(discordText(form), 'discord')">
                {{ copied === 'discord' ? 'Copied!' : 'Copy for Discord' }}
            </button>
            <button type="button" class="link" :disabled="!ready" @click="openIssue">Submit on GitHub</button>
        </div>

        <p v-if="sendState === 'sent'" class="status ok" role="status">
            ✓ Sent! A guild maintainer will check it and add it to the leaderboard.
        </p>
        <p v-else-if="sendState === 'failed'" class="status err" role="alert">
            Couldn't send it ({{ sendError }}). Try again, or use Copy for Discord and post it with your screenshot.
        </p>
        <p v-else class="hint">
            <strong>Submit</strong> sends these details and your screenshot to the guild maintainers, no account needed.
            Prefer Discord? Copy the text, post it in the guild Discord and attach your screenshot.
        </p>

        <details v-if="ready" class="maintainer">
            <summary>For maintainers: JSON entry</summary>
            <pre>{{ entryJson }}</pre>
            <button type="button" @click="copy(entryJson, 'json')">{{ copied === 'json' ? 'Copied!' : 'Copy JSON' }}</button>
        </details>
    </div>
</template>

<style scoped>
.submit {
    margin: 24px 0;
}

.dropzone {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 140px;
    padding: 16px;
    border: 2px dashed var(--vp-c-divider);
    border-radius: 12px;
    background: var(--vp-c-bg-soft);
    color: var(--vp-c-text-2);
    text-align: center;
    cursor: pointer;
    transition: border-color 0.2s ease;
}

.dropzone:hover,
.dropzone.dragging {
    border-color: var(--vp-c-brand);
}

.dropzone input {
    display: none;
}

.dropzone img {
    max-width: 100%;
    max-height: 240px;
    border-radius: 8px;
}

.status {
    font-size: 0.9rem;
    color: var(--vp-c-text-2);
}

.status.ok {
    color: var(--vp-c-brand);
}

.status.err {
    color: var(--vp-c-danger-1);
}

.fields {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 12px 16px;
    margin-top: 16px;
}

.fields label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 0.85rem;
    color: var(--vp-c-text-2);
}

.fields .wide {
    grid-column: 1 / -1;
}

.fields input,
.fields select {
    padding: 8px 10px;
    border: 1px solid var(--vp-c-divider);
    border-radius: 8px;
    background: var(--vp-c-bg-soft);
    color: var(--vp-c-text-1);
    font-size: 0.95rem;
}

.fields input:focus,
.fields select:focus {
    outline: none;
    border-color: var(--vp-c-brand);
}

/* Read from the screenshot: ask for a double-check */
.fields .read input,
.fields .read select {
    border-color: var(--vp-c-brand);
    background: var(--vp-c-brand-soft);
}

.missing {
    font-size: 0.85rem;
    color: var(--vp-c-warning-1);
}

.actions {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin-top: 16px;
}

.actions button,
.maintainer button {
    padding: 8px 16px;
    border: 1px solid var(--vp-c-divider);
    border-radius: 8px;
    background: var(--vp-c-bg-soft);
    color: var(--vp-c-text-1);
    font-weight: 600;
    cursor: pointer;
}

.actions button.primary {
    border-color: var(--vp-button-brand-border);
    background: var(--vp-button-brand-bg);
    color: var(--vp-button-brand-text);
}

.actions button.primary:not(:disabled):hover {
    background: var(--vp-button-brand-hover-bg);
}

.actions button.link {
    border-color: transparent;
    background: transparent;
    color: var(--vp-c-text-2);
    font-weight: 500;
}

.actions button.link:not(:disabled):hover {
    color: var(--vp-c-brand);
}

.actions button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

.hint {
    font-size: 0.8rem;
    color: var(--vp-c-text-2);
}

.maintainer {
    margin-top: 16px;
    font-size: 0.85rem;
}

.maintainer pre {
    padding: 12px;
    border-radius: 8px;
    background: var(--vp-c-bg-alt);
    overflow-x: auto;
}
</style>
