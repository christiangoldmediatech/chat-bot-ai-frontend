<script setup lang="ts">
type Preset = 'today' | '7d' | '30d' | '90d' | 'custom'

const DEFAULT_PRESET: Preset = '30d'

const ROLLING_PRESETS: { key: Preset, label: string }[] = [
  { key: 'today', label: 'admin.dashboard.range.today' },
  { key: '7d', label: 'admin.dashboard.range.d7' },
  { key: '30d', label: 'admin.dashboard.range.d30' },
  { key: '90d', label: 'admin.dashboard.range.d90' },
]

const TONE_STYLES = {
  light: {
    group: 'border border-slate-200 bg-white',
    active: 'bg-slate-900 text-white shadow-sm',
    idle: 'text-slate-600 hover:bg-slate-100',
    customActive: 'border-slate-900',
    input: 'text-slate-700',
    separator: 'text-slate-400',
    apply: 'bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40',
    focus: 'focus-visible:ring-slate-900',
  },
  dark: {
    group: 'bg-slate-950/25 ring-1 ring-white/20',
    active: 'bg-white text-slate-900 shadow-sm',
    idle: 'text-white/85 hover:bg-white/15 hover:text-white',
    customActive: 'ring-white/70',
    input: 'text-white [color-scheme:dark]',
    separator: 'text-white/60',
    apply: 'bg-white text-slate-900 hover:bg-slate-100 disabled:bg-white/20 disabled:text-white/60',
    focus: 'focus-visible:ring-white',
  },
} as const

const props = withDefaults(defineProps<{
  modelValue: { from: string; to: string }
  tone?: 'light' | 'dark'
  showCustom?: boolean
}>(), { tone: 'light', showCustom: true })
const emit = defineEmits<{
  'update:modelValue': [v: { from: string; to: string }]
}>()

const route = useRoute()
const router = useRouter()

const styles = computed(() => TONE_STYLES[props.tone])

const preset = ref<Preset>((route.query.preset as Preset) || DEFAULT_PRESET)
const customFrom = ref('')
const customTo = ref('')

function toIsoStart(d: Date): string {
  const dd = new Date(d)
  dd.setHours(0, 0, 0, 0)
  return dd.toISOString()
}
function toIsoEnd(d: Date): string {
  const dd = new Date(d)
  dd.setHours(23, 59, 59, 999)
  return dd.toISOString()
}
function daysAgo(n: number): Date {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d
}

/**
 * Parse a YYYY-MM-DD string (the value emitted by `<input type="date">`) as a
 * local-time Date at midnight. We cannot use `new Date("2026-10-08")` because
 * the HTML spec says date-only ISO strings are interpreted as UTC — which
 * shifts the day backward for every tenant west of UTC. Building the Date
 * through `new Date(y, m-1, d)` honors the browser's local timezone, matching
 * what the user picked in the UI.
 */
function parseLocalDate(ymd: string): Date | null {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return null
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

/**
 * Format a Date as YYYY-MM-DD using the browser's local timezone so we can
 * hydrate the two <input type="date"> values from the URL without the same
 * UTC-shift bug.
 */
function toYmdLocal(iso: string): string {
  const d = new Date(iso)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function computeRange(p: Preset): { from: string; to: string } {
  const now = new Date()
  switch (p) {
    case 'today':
      return { from: toIsoStart(now), to: toIsoEnd(now) }
    case '7d':
      return { from: toIsoStart(daysAgo(6)), to: toIsoEnd(now) }
    case '30d':
      return { from: toIsoStart(daysAgo(29)), to: toIsoEnd(now) }
    case '90d':
      return { from: toIsoStart(daysAgo(89)), to: toIsoEnd(now) }
    case 'custom': {
      const fromDate = customFrom.value ? parseLocalDate(customFrom.value) : null
      const toDate = customTo.value ? parseLocalDate(customTo.value) : null
      return {
        from: fromDate ? toIsoStart(fromDate) : props.modelValue.from,
        to: toDate ? toIsoEnd(toDate) : props.modelValue.to,
      }
    }
  }
}

function apply(p: Preset): void {
  preset.value = p
  const range = computeRange(p)
  emit('update:modelValue', { from: range.from, to: range.to })
  router.replace({
    query: {
      ...route.query,
      preset: p,
      from: range.from,
      to: range.to,
    },
  })
}

function syncRollingRange(): boolean {
  if (preset.value === 'custom') return false
  const next = computeRange(preset.value)
  if (next.from === props.modelValue.from && next.to === props.modelValue.to) return false
  apply(preset.value)
  return true
}

const isDefault = computed(() => preset.value === DEFAULT_PRESET)

function reset(): void {
  customFrom.value = ''
  customTo.value = ''
  apply(DEFAULT_PRESET)
}

function applyCustomRange(fromYmd: string, toYmd: string): void {
  customFrom.value = fromYmd
  customTo.value = toYmd
  apply('custom')
}

defineExpose({ syncRollingRange, isDefault, reset, applyCustomRange })

onMounted(() => {
  const q = route.query
  if (q.from && q.to) {
    const fromIso = String(q.from)
    const toIso = String(q.to)
    emit('update:modelValue', { from: fromIso, to: toIso })
    // Prefill the custom inputs so the user keeps editing the same range
    // instead of starting from blank fields when they arrive via a direct link.
    if (preset.value === 'custom') {
      customFrom.value = toYmdLocal(fromIso)
      customTo.value = toYmdLocal(toIso)
    }
  } else {
    apply(preset.value)
  }
})
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <div
      class="inline-flex rounded-xl p-1 text-xs"
      :class="styles.group"
      role="group"
      :aria-label="$t('admin.dashboard.range.label')"
    >
      <button
        v-for="p in ROLLING_PRESETS"
        :key="p.key"
        type="button"
        class="px-3 py-1.5 rounded-lg transition-colors font-medium focus-visible:outline-none focus-visible:ring-2"
        :class="[styles.focus, preset === p.key ? styles.active : styles.idle]"
        :aria-pressed="preset === p.key"
        @click="apply(p.key)"
      >
        {{ $t(p.label) }}
      </button>
    </div>
    <div
      v-show="showCustom"
      class="inline-flex items-center gap-1 rounded-xl p-1 text-xs transition-colors"
      :class="[styles.group, preset === 'custom' ? styles.customActive : '']"
    >
      <input
        v-model="customFrom"
        type="date"
        class="rounded-lg bg-transparent px-2 py-1.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2"
        :class="[styles.input, styles.focus]"
        :max="customTo || undefined"
        :aria-label="$t('admin.dashboard.range.from')"
      >
      <span class="text-xs" :class="styles.separator" aria-hidden="true">→</span>
      <input
        v-model="customTo"
        type="date"
        class="rounded-lg bg-transparent px-2 py-1.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2"
        :class="[styles.input, styles.focus]"
        :min="customFrom || undefined"
        :aria-label="$t('admin.dashboard.range.to')"
      >
      <button
        type="button"
        class="rounded-lg px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2"
        :class="[styles.apply, styles.focus]"
        :disabled="!customFrom || !customTo"
        @click="apply('custom')"
      >
        {{ $t('admin.dashboard.range.apply') }}
      </button>
    </div>
  </div>
</template>
